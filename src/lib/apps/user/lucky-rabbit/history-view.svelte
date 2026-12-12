<script lang="ts">
  import { get_app_context } from "$lib/core/contexts/app";
  import { Button, CopyButton, EmptyState, Input, Section } from "$lib/core/components/ui";
  import { format_datetime } from "$lib/core/utils";
  import { check_preset, to_draft } from "$kit/utils/draws";
  import { ArrowCounterClockwise as ArrowCounterClockwiseIcon, ClockCounterClockwise as ClockCounterClockwiseIcon } from "phosphor-svelte";
  import NumbersView from "./numbers-view.svelte";
  import { ritual_info } from "./rituals";
  import { cast_sets, parse_seed, type SetDraw } from "./seed";
  import { MAX_HISTORY, type LuckyStorage } from "./storage";

  interface Props {
    data: { value: LuckyStorage };
  }

  let { data }: Props = $props();

  const { window: win } = get_app_context();

  let seed_text = $state("");
  let replay = $state.raw<SetDraw[] | null>(null);

  const sets = $derived(data.value.sets);
  const seed = $derived(parse_seed(seed_text));
  const checked = $derived(sets.map((set) => ({ set, result: check_preset(to_draft(set), "set") })));
  const valid = $derived(checked.flatMap(({ result }) => (result.ok ? [result.value] : [])));
  const skipped = $derived(checked.filter(({ result }) => !result.ok).map(({ set }) => set.name || "A set without a name"));
  const seed_error = $derived(seed_text.trim() !== "" && seed === null ? "A seed is 64 characters of 0–9 and a–f." : null);

  function run_replay() {
    if (!seed || valid.length === 0) return;
    replay = cast_sets(valid, seed);
  }

  async function clear() {
    const confirmed = await win.confirm("Clear the history?", {
      detail: `All ${data.value.history.length} casts and their seeds are removed. This can't be undone.`,
      confirm_label: "Clear",
      danger: true,
    });
    if (confirmed) data.value.history = [];
  }
</script>

<Section title="Replay a seed" description="Paste a seed to draw its numbers again. It draws your current sets; the same seed and set always give the same numbers.">
  <div class="flex flex-col gap-3 px-4 py-3">
    <div class="flex flex-col gap-2 @md:flex-row @md:items-center">
      <Input
        size="sm"
        class="w-full min-w-0 font-mono @md:flex-1"
        aria-label="Seed"
        placeholder="Seed"
        autocomplete="off"
        spellcheck="false"
        aria-invalid={seed_error !== null}
        bind:value={() => seed_text, (value) => ((seed_text = String(value ?? "")), (replay = null))}
      />
      <Button size="sm" disabled={!seed || valid.length === 0} onclick={run_replay}><ArrowCounterClockwiseIcon weight="bold" />Replay</Button>
    </div>
    {#if seed_error}<p role="alert" class="text-ui text-error">{seed_error}</p>{/if}
    {#if skipped.length > 0}
      <p class="text-ui text-foreground/65">Not drawn, needs fixing in Sets: {skipped.join(", ")}.</p>
    {/if}
    {#if replay}
      {#each replay as draw (draw.set.id)}
        <div class="flex flex-col gap-1.5">
          <p class="text-ui font-medium">{draw.set.name}</p>
          <NumbersView set={draw.set} result={draw.result} />
        </div>
      {/each}
    {/if}
  </div>
</Section>

<Section title="Last casts" description="Up to {MAX_HISTORY} casts, newest first. Only the seed is kept, never what you drew, typed or said.">
  {#snippet actions()}
    {#if data.value.history.length > 0}
      <Button size="sm" variant="quiet" onclick={clear}>Clear</Button>
    {/if}
  {/snippet}
  {#each data.value.history as cast (cast.id)}
    {@const by = ritual_info(cast.ritual)}
    <div class="flex flex-col gap-2 px-4 py-3">
      <div class="flex items-center gap-2">
        <by.icon class="size-4 shrink-0 text-foreground/65" weight="duotone" />
        <p class="min-w-0 flex-1 truncate text-ui text-foreground/65">{by.label} · {format_datetime(cast.at)}</p>
        <CopyButton text={cast.seed} label="Copy seed" />
      </div>
      {#each cast.draws as draw (draw.set.id)}
        <div class="flex flex-col gap-1">
          <p class="text-ui font-medium">{draw.set.name}</p>
          <NumbersView set={draw.set} result={draw.result} size="sm" />
        </div>
      {/each}
      <code class="truncate font-mono text-2xs text-foreground/65">{cast.seed}</code>
    </div>
  {:else}
    <EmptyState icon={ClockCounterClockwiseIcon} title="No casts yet" description="Every cast lands here with its seed, so you can replay it later." />
  {/each}
</Section>
