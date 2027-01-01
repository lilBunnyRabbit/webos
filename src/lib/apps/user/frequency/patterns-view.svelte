<script lang="ts">
  import { Button, EmptyState, Section, Select, Spinner } from "$lib/core/components/ui";
  import { get_app_context } from "$lib/core/contexts/app";
  import { cn } from "$lib/core/utils";
  import { day_key } from "$lib/core/utils/date";
  import { LineChart, type ChartTick } from "$kit/components/chart";
  import { HourglassMedium, MagnifyingGlass, Warning } from "phosphor-svelte";
  import { untrack } from "svelte";
  import { z } from "zod";
  import { TINT } from "../throne-log/colors";
  import { PROFILE_COLORS } from "../throne-log/log";
  import { find } from "./find";
  import { format_day, next_day, per_day, tracked_counts, type Entry, type Thing } from "./log";
  import { MIN_DAYS, type PatternReport } from "./patterns";
  import { describe_pattern } from "./sentences";

  interface Props {
    things: Thing[];
    entries: Entry[];
    by_thing: Map<string, Entry[]>;
    tracked: string[];
    now: number;
  }

  let { things, entries, by_thing, tracked, now }: Props = $props();

  const PAGE = 8;
  const DAYS = 30;

  const { storage } = get_app_context();
  const pair = storage.window<[string, string] | null>("pair", null, z.tuple([z.string(), z.string()]).nullable());

  let report = $state.raw<PatternReport | null>(null);
  let error = $state<string | null>(null);
  let all_shown = $state(false);

  const today = $derived(day_key(new Date(now)));

  $effect(() => {
    void today;
    const input = {
      things: things.map(({ id, created }) => ({ id, created })),
      entries: entries.map(({ thing, at }) => ({ thing, at })),
      now: untrack(() => now),
    };
    let current = true;
    find(input).then(
      (found) => {
        if (!current) return;
        report = found;
        error = null;
      },
      (reason) => {
        if (current) error = String(reason);
      }
    );
    return () => (current = false);
  });

  const thing_of = (id: string) => things.find((thing) => thing.id === id);
  const name_of = (id: string) => thing_of(id)?.name ?? "";
  // The report lags a moment behind a thing deleted in another window.
  const patterns = $derived((report?.patterns ?? []).filter((pattern) => thing_of(pattern.a) && thing_of(pattern.b)));

  const chosen = $derived.by(() => {
    const [a, b] = pair.value ?? [];
    const first = (a && thing_of(a)) || things[0];
    const second = (b && b !== first?.id && thing_of(b)) || things.find((thing) => thing !== first);
    return first && second ? { a: first, b: second } : null;
  });
  const options = $derived(things.map((thing) => ({ value: thing.id, label: `${thing.emoji} ${thing.name}` })));

  function choose(side: 0 | 1, id: string) {
    if (!chosen) return;
    const [a, b] = [chosen.a.id, chosen.b.id];
    // Picking the other side's thing swaps the two.
    if (side === 0) pair.value = [id, id === b ? a : b];
    else pair.value = [id === a ? b : a, id];
  }

  const chart = $derived.by(() => {
    if (!chosen) return null;
    const { a, b } = chosen;
    const from = per_day([], now, DAYS)[0].day;
    const counts = (thing: Thing) => tracked_counts(thing, by_thing.get(thing.id) ?? [], tracked, now).filter(({ day }) => day >= from);
    const [all_a, all_b] = [counts(a), counts(b)];
    // Both lists run to the same last day, so the days they share are the shorter one's.
    const length = Math.min(all_a.length, all_b.length);
    if (length < 2) return null;
    const [list_a, list_b] = [all_a.slice(-length), all_b.slice(-length)];
    const days = list_a.map(({ day }) => day);
    const breaks = days.map((day, i) => i > 0 && next_day(days[i - 1]) !== day);
    const color_b = b.color === a.color ? PROFILE_COLORS.find((color) => color !== a.color)! : b.color;
    const ticks: ChartTick[] = [
      { at: 0, text: format_day(days[0], { month: "short", day: "numeric" }), align: "start" },
      { at: length - 1, text: format_day(days[length - 1], { month: "short", day: "numeric" }), align: "end" },
    ];
    return {
      series: [
        { id: a.id, name: a.name, color: a.color, values: list_a.map(({ count }) => count), breaks },
        { id: b.id, name: b.name, color: color_b, values: list_b.map(({ count }) => count), breaks },
      ],
      titles: days.map((day, i) => `${format_day(day)}: ${a.name} ${list_a[i].count}, ${b.name} ${list_b[i].count}`),
      ticks,
    };
  });

  const days_text = (days: number) => `${days} more ${days === 1 ? "day" : "days"}`;

  const verdict = $derived.by(() => {
    if (!report || !chosen) return [];
    const ids = [chosen.a.id, chosen.b.id];
    const found = patterns.filter((pattern) => pattern.a !== pattern.b && ids.includes(pattern.a) && ids.includes(pattern.b));
    if (found.length) return found.map((pattern) => describe_pattern(pattern, name_of).sentence);
    const status = report.pairs.find((each) => ids.includes(each.a) && ids.includes(each.b));
    if (!status) return [];
    if (status.tests) return ["No pattern between these two so far."];
    if (status.days < MIN_DAYS) return [`They share ${status.days} tracked ${status.days === 1 ? "day" : "days"}. Patterns need at least ${days_text(status.need)}.`];
    if (status.need) return [`Their counts are too even to compare. Patterns need at least ${days_text(status.need)} that differ from the usual.`];
    return ["Their counts never change, so there's nothing to compare."];
  });

  const early = $derived.by(() => {
    if (!report || report.tests) return null;
    if (report.days < MIN_DAYS) return `You've tracked ${report.days} of the ${MIN_DAYS} days it takes. At least ${days_text(report.need)} to go, and today counts once it's over.`;
    if (report.need) return `Your counts are nearly the same every day. Patterns need at least ${days_text(report.need)} that differ from the usual.`;
    return "Your counts are the same every day, so there's nothing to compare.";
  });
</script>

<div class="mx-auto grid max-w-4xl gap-8 p-4 @md:p-6">
  {#if error}
    <EmptyState icon={Warning} tone="error" title="Couldn't look for patterns" details={error} class="h-auto" />
  {:else if !report}
    <div class="grid h-48 place-items-center"><Spinner label="Looking for patterns" /></div>
  {:else if early}
    <EmptyState icon={HourglassMedium} title="Too early for patterns" description={early} class="h-auto" />
  {:else if patterns.length === 0}
    <EmptyState
      icon={MagnifyingGlass}
      title="No pattern found"
      description="Checked {report.tests} possible {report.tests === 1 ? 'link' : 'links'} over {report.days} tracked days, and none is clearer than chance. It looks again as you log."
      class="h-auto"
    />
  {:else}
    <Section title="What goes together" description="Links, clearest first. A link doesn't say that one causes the other." flush>
      <ul class="grid gap-3 @3xl:grid-cols-2">
        {#each all_shown ? patterns : patterns.slice(0, PAGE) as pattern (`${pattern.kind}:${pattern.a}:${pattern.b}`)}
          {@const text = describe_pattern(pattern, name_of)}
          <li class="grid content-start gap-5 rounded-xl bg-background-light p-4 ring-1 ring-foreground/8 @md:p-5">
            <div class="grid gap-3">
              <span class="flex gap-1.5" aria-hidden="true">
                {#each new Set([pattern.a, pattern.b]) as id (id)}
                  {@const thing = thing_of(id)!}
                  <span class={cn("grid size-10 place-items-center rounded-full text-xl", TINT[thing.color])}>{thing.emoji}</span>
                {/each}
              </span>
              <p class="text-base font-semibold text-pretty">{text.sentence}</p>
            </div>
            <dl class="grid grid-cols-2 gap-4">
              {#each text.numbers as number (number.label)}
                <div class="flex flex-col justify-between gap-1">
                  <dt class="text-2xs text-pretty text-foreground/65">{number.label}</dt>
                  <dd class="text-base font-medium tabular-nums">{number.value}</dd>
                </div>
              {/each}
            </dl>
            <p class="text-2xs text-foreground/65">{text.basis}</p>
          </li>
        {/each}
      </ul>
      {#if !all_shown && patterns.length > PAGE}
        <div class="flex justify-center pt-1">
          <Button variant="quiet" onclick={() => (all_shown = true)}>Show all {patterns.length}</Button>
        </div>
      {/if}
    </Section>
  {/if}

  {#if chosen}
    <Section title="Compare two" description="Times per tracked day, the last {DAYS} days. The lines break where nothing was logged.">
      <div class="grid gap-5 p-4 @md:p-5">
        <div class="grid gap-4 @sm:grid-cols-2">
          <label class="grid gap-1.5">
            <span class="text-2xs text-foreground/65">First</span>
            <Select bind:value={() => chosen.a.id, (id) => choose(0, id)} {options} />
          </label>
          <label class="grid gap-1.5">
            <span class="text-2xs text-foreground/65">Second</span>
            <Select bind:value={() => chosen.b.id, (id) => choose(1, id)} {options} />
          </label>
        </div>
        {#if chart}
          <LineChart series={chart.series} titles={chart.titles} ticks={chart.ticks} label="{chosen.a.name} and {chosen.b.name} per day" />
        {:else}
          <p class="py-6 text-center text-ui text-foreground/65">The chart starts after two days with both tracked.</p>
        {/if}
        {#if verdict.length}
          <ul class="grid gap-1.5 text-ui">
            {#each verdict as line (line)}<li>{line}</li>{/each}
          </ul>
        {/if}
      </div>
    </Section>
  {:else}
    <p class="text-center text-ui text-foreground/65">Add a second thing to compare the two.</p>
  {/if}
</div>
