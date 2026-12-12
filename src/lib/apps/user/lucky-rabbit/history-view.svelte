<script lang="ts">
  import { get_app_context } from "$lib/core/contexts/app";
  import { Button, CopyButton, EmptyState, Input, Section, Select } from "$lib/core/components/ui";
  import { format_datetime } from "$lib/core/utils";
  import { check_preset, to_draft, type DrawPreset, type DrawResult } from "$kit/utils/draws";
  import { ArrowCounterClockwise as ArrowCounterClockwiseIcon, ClockCounterClockwise as ClockCounterClockwiseIcon } from "phosphor-svelte";
  import NumbersView from "./numbers-view.svelte";
  import { ritual_info } from "./rituals";
  import { cast_numbers, parse_seed } from "./seed";
  import { MAX_HISTORY, type LuckyStorage } from "./storage";

  interface Props {
    data: { value: LuckyStorage };
    set_id: string | null;
  }

  let { data, set_id = $bindable() }: Props = $props();

  const { window: win } = get_app_context();

  let seed_text = $state("");
  let replay = $state.raw<{ set: DrawPreset; result: DrawResult } | null>(null);

  const sets = $derived(data.value.sets);
  const set = $derived(sets.find((item) => item.id === set_id) ?? sets[0] ?? null);
  const seed = $derived(parse_seed(seed_text));
  const checked = $derived(set ? check_preset(to_draft(set), "set") : null);
  const seed_error = $derived(seed_text.trim() !== "" && seed === null ? "A seed is 64 characters of 0–9 and a–f." : null);

  function run_replay() {
    if (!seed || !checked?.ok) return;
    replay = { set: checked.value, result: cast_numbers(checked.value, seed) };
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

<Section title="Replay a seed" description="Paste a seed to draw its numbers again. The same seed and set always give the same numbers.">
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
      <div class="flex items-center gap-2">
        {#if set}
          <Select
            size="sm"
            class="min-w-0 flex-1 @md:w-40 @md:flex-none"
            aria-label="Set"
            options={sets.map((item) => ({ value: item.id, label: item.name }))}
            bind:value={() => set.id, (id) => ((set_id = id), (replay = null))}
          />
        {/if}
        <Button size="sm" disabled={!seed || !checked?.ok} onclick={run_replay}><ArrowCounterClockwiseIcon weight="bold" />Replay</Button>
      </div>
    </div>
    {#if seed_error}<p role="alert" class="text-ui text-error">{seed_error}</p>{/if}
    {#if replay}
      <NumbersView set={replay.set} result={replay.result} />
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
        <p class="min-w-0 flex-1 truncate text-ui"><span class="font-medium">{cast.set.name}</span> <span class="text-foreground/65">· {by.label} · {format_datetime(cast.at)}</span></p>
        <CopyButton text={cast.seed} label="Copy seed" />
      </div>
      <NumbersView set={cast.set} result={cast.result} size="sm" />
      <code class="truncate font-mono text-2xs text-foreground/65">{cast.seed}</code>
    </div>
  {:else}
    <EmptyState icon={ClockCounterClockwiseIcon} title="No casts yet" description="Every cast lands here with its seed, so you can replay it later." />
  {/each}
</Section>
