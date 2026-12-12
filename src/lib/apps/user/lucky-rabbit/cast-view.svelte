<script lang="ts">
  import { get_app_context } from "$lib/core/contexts/app";
  import { Button, CopyButton, EmptyState } from "$lib/core/components/ui";
  import { format_datetime } from "$lib/core/utils";
  import { check_preset, to_draft, type DrawPreset } from "$kit/utils/draws";
  import { Clover as CloverIcon, Plus as PlusIcon, Ticket as TicketIcon } from "phosphor-svelte";
  import { z } from "zod";
  import NumbersView from "./numbers-view.svelte";
  import BreatheRitual from "./rituals/breathe-ritual.svelte";
  import DrawRitual from "./rituals/draw-ritual.svelte";
  import LookRitual from "./rituals/look-ritual.svelte";
  import ShakeRitual from "./rituals/shake-ritual.svelte";
  import TapRitual from "./rituals/tap-ritual.svelte";
  import TypeRitual from "./rituals/type-ritual.svelte";
  import { RITUAL_INFO, ritual_info } from "./rituals";
  import { RITUALS, cast_sets, format_draws, seed_of_act, type Ritual } from "./seed";
  import { add_cast, clone_set, missing_starters, type Cast, type LuckyStorage } from "./storage";
  import { CHECKING, check_support, type Support } from "./support";

  interface Props {
    data: { value: LuckyStorage };
    onsets: () => void;
  }

  let { data, onsets }: Props = $props();

  const STAGES = {
    draw: DrawRitual,
    type: TypeRitual,
    tap: TapRitual,
    shake: ShakeRitual,
    breathe: BreatheRitual,
    look: LookRitual,
  } as const;

  const { storage, window: win } = get_app_context();
  const ritual = storage.window<Ritual>("ritual", "draw", z.enum(RITUALS));

  let support = $state<Support>(CHECKING);
  let charge = $state(0);
  let attempt = $state(0);
  let stage = $state<{ collect(): number[] } | null>(null);
  let casting = $state(false);
  let shown = $state.raw<Cast | null>(null);

  const sets = $derived(data.value.sets);
  const checked = $derived(sets.map((set) => check_preset(to_draft(set), "set")));
  const valid = $derived(checked.flatMap((result) => (result.ok ? [result.value] : [])));
  const broken = $derived.by(() => {
    for (const [index, result] of checked.entries()) if (!result.ok) return `${sets[index].name || "A set"}: ${result.error}`;
    return null;
  });
  const ready = $derived(sets.length > 0 && broken === null);
  const info = $derived(ritual_info(ritual.value));
  const reason = $derived(support[ritual.value]);
  const Stage = $derived(STAGES[ritual.value]);

  $effect(() => {
    let live = true;
    void check_support().then((result) => {
      if (live) support = result;
    });
    return () => {
      live = false;
    };
  });

  $effect(() => {
    if (!shown) return;
    return win.on_back(() => {
      again();
      return true;
    });
  });

  function start_over() {
    charge = 0;
    attempt += 1;
  }

  function pick(value: Ritual) {
    if (value === ritual.value) return;
    ritual.value = value;
    start_over();
  }

  function again() {
    shown = null;
    start_over();
  }

  async function cast() {
    if (!stage || !ready || charge < 1 || casting) return;
    casting = true;
    try {
      const seed = await seed_of_act(ritual.value, stage.collect());
      const snapshots: DrawPreset[] = valid.map(clone_set);
      const entry: Cast = { id: crypto.randomUUID(), at: Date.now(), ritual: ritual.value, seed, draws: cast_sets(snapshots, seed) };
      data.value.history = add_cast(data.value.history, entry);
      shown = entry;
    } finally {
      casting = false;
    }
  }
</script>

{#if shown}
  {@const by = ritual_info(shown.ritual)}
  <section aria-labelledby="lucky-result" class="flex flex-col gap-5 rounded-xl bg-background-light p-5 ring-1 ring-foreground/8 @md:p-6">
    <header class="flex flex-col gap-1">
      <p id="lucky-result" class="text-2xs font-medium tracking-wide text-foreground/65 uppercase">Your lucky numbers</p>
      <p class="flex items-center gap-1.5 text-ui text-foreground/65"><by.icon class="size-3.5" />{by.label} · {format_datetime(shown.at)}</p>
    </header>
    {#each shown.draws as draw (draw.set.id)}
      <div class="flex flex-col gap-2">
        <h2 class="text-lg font-semibold">{draw.set.name}</h2>
        <NumbersView set={draw.set} result={draw.result} size="lg" />
      </div>
    {/each}
    <div class="flex flex-col gap-1 rounded-lg bg-foreground/5 px-3 py-2">
      <div class="flex items-center justify-between gap-2">
        <p class="text-2xs font-medium tracking-wide text-foreground/65 uppercase">Seed</p>
        <CopyButton text={shown.seed} label="Copy seed" />
      </div>
      <code class="font-mono text-2xs break-all text-foreground/80">{shown.seed}</code>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <Button variant="primary" onclick={again}><CloverIcon weight="bold" />Cast again</Button>
      <CopyButton text={format_draws(shown.draws)} label="Copy numbers" size="md" />
    </div>
  </section>
{:else if sets.length === 0}
  <EmptyState icon={TicketIcon} title="No sets to draw from" description="A set is one or more lists of numbers, like a lottery ticket. Make one, or bring back the starter games.">
    {#snippet actions()}
      <Button variant="primary" onclick={onsets}><PlusIcon weight="bold" />New set</Button>
      {#if missing_starters(sets).length > 0}
        <Button onclick={() => (data.value.sets = [...sets, ...missing_starters(sets)])}>Add starter sets</Button>
      {/if}
    {/snippet}
  </EmptyState>
{:else}
  <p class="text-ui text-foreground/80">
    Draws for {sets.map((item) => item.name).join(", ")}
    <button type="button" class="text-foreground/65 underline" onclick={onsets}>Edit sets</button>
  </p>

  <div role="group" aria-label="Ritual" class="grid grid-cols-3 gap-1.5 @lg:grid-cols-6">
    {#each RITUAL_INFO as item (item.value)}
      {@const unavailable = support[item.value] !== null}
      <Button
        variant="quiet"
        pressed={ritual.value === item.value}
        class={["h-auto flex-col gap-1 py-2.5 pointer-coarse:h-auto", unavailable && "text-foreground/45"]}
        onclick={() => pick(item.value)}
      >
        <item.icon class="size-5!" weight="duotone" />
        {item.label}
      </Button>
    {/each}
  </div>

  <p class="text-ui text-foreground/65">{info.hint}</p>

  <div class="relative h-64 overflow-hidden rounded-xl bg-[light-dark(var(--background-lightest),var(--background-darker))] ring-1 ring-foreground/8 @md:h-80">
    {#if reason}
      <EmptyState class="h-full" icon={info.icon} title="{info.label} isn't available here" description={reason} />
    {:else}
      {#key attempt}
        <Stage bind:this={stage} bind:charge />
      {/key}
    {/if}
  </div>

  {#if broken}
    <p role="alert" class="text-ui text-error">{broken} <button type="button" class="underline" onclick={onsets}>Edit the set</button></p>
  {/if}

  <div class="flex flex-wrap items-center gap-3">
    <div
      role="progressbar"
      aria-label="Charge"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(charge * 100)}
      class="h-2 min-w-24 flex-1 overflow-hidden rounded-full bg-foreground/8"
    >
      <div class="h-full rounded-full bg-primary transition-[width] duration-150" style:width="{charge * 100}%"></div>
    </div>
    <Button variant="quiet" disabled={charge === 0 || reason !== null} onclick={start_over}>Start over</Button>
    <Button variant="primary" disabled={charge < 1 || casting || reason !== null || !ready} onclick={cast}><CloverIcon weight="bold" />Cast</Button>
  </div>
{/if}
