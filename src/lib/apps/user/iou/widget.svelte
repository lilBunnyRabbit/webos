<script lang="ts">
  import kernel, { type AppsService, type WidgetProps } from "$lib/core/api";
  import { app_data_path, json_file } from "$lib/core/contexts/app";
  import { cn } from "$lib/core/utils";
  import { APP_ID, EMPTY_FILE, LEDGER_FILE, LedgerFileSchema, Standing, format_money, from_minor, summarize, totals_of, type Balance, type PersonSummary } from "./ledger";

  let { size }: WidgetProps = $props();

  const apps = $derived(kernel.service<AppsService>("apps"));

  const file = json_file(app_data_path(APP_ID, LEDGER_FILE), EMPTY_FILE, LedgerFileSchema);
  $effect(() => () => file.release());

  const totals = $derived(totals_of(file.value));
  const size_of = (summary: PersonSummary) => Math.abs(from_minor(summary.balances[0].minor, summary.balances[0].currency));
  const owing = $derived(
    summarize(file.value)
      .filter((summary) => summary.standing !== Standing.SETTLED)
      .sort((a, b) => size_of(b) - size_of(a) || a.person.name.localeCompare(b.person.name))
  );
  const shown = $derived(owing.slice(0, size.h >= 3 ? (size.w >= 3 ? 5 : 3) : size.h === 2 ? (size.w >= 3 ? 2 : 1) : 0));
  const first = (balances: Balance[]) => (balances.length ? format_money(balances[0].minor, balances[0].currency) : format_money(0, file.value.currency));
  const more = (balances: Balance[]) => (balances.length > 1 ? ` +${balances.length - 1}` : "");
  const tone = (balances: Balance[], fill: string) => (balances.length ? fill : "text-foreground/45");
</script>

{#snippet total(label: string, balances: Balance[], fill: string, compact: boolean)}
  <span class={cn("flex min-w-0", compact ? "items-baseline justify-between gap-2" : "flex-col")}>
    <span class="min-w-0 truncate text-2xs font-medium tracking-wide text-foreground/65 uppercase">{label}</span>
    <span class={cn("shrink-0 truncate font-mono leading-tight font-medium tabular-nums", compact ? "text-ui" : "text-[clamp(0.9375rem,10cqi,1.5rem)] @[13rem]:text-[clamp(0.9375rem,6cqi,1.5rem)]", tone(balances, fill))}>
      {first(balances)}<span class="text-2xs text-foreground/55">{more(balances)}</span>
    </span>
  </span>
{/snippet}

<button type="button" class={cn("@container flex h-full w-full flex-col gap-2 overflow-hidden p-3 text-left", size.h < 2 && "justify-center")} onclick={() => apps.launch(APP_ID)} title="Open IOU">
  {#if size.h < 2}
    {@render total("To you", totals.owed_to_you, "text-primary", true)}
    {@render total("You owe", totals.you_owe, "text-secondary", true)}
  {:else}
    <span class="grid w-full gap-2 @[13rem]:grid-cols-2">
      {@render total("Owed to you", totals.owed_to_you, "text-primary", false)}
      {@render total("You owe", totals.you_owe, "text-secondary", false)}
    </span>
    {#if shown.length}
      <ul class="grid w-full gap-1 border-t border-foreground/8 pt-2">
        {#each shown as summary (summary.person.id)}
          <li class="flex min-w-0 items-baseline gap-2 text-ui">
            <span class="min-w-0 flex-1 truncate">{summary.person.name}</span>
            <span class={cn("font-mono tabular-nums", summary.balances[0].minor > 0 ? "text-primary" : "text-secondary")}>
              {first(summary.balances)}<span class="text-2xs text-foreground/55">{more(summary.balances)}</span>
            </span>
          </li>
        {/each}
      </ul>
    {:else if file.ready && !file.value.people.length}
      <span class="text-2xs text-foreground/65">Add people in IOU to see who owes whom.</span>
    {/if}
  {/if}
</button>
