<script lang="ts">
  import { Button, Section } from "$lib/core/components/ui";
  import { cn } from "$lib/core/utils";
  import { ClockCounterClockwise, NotePencil, Play, Plus, Stop, X } from "phosphor-svelte";
  import { BarChart } from "$kit/components/chart";
  import { SWATCH, TINT } from "$kit/components/badge-picker";
  import { INK } from "./colors";
  import { LOCATION_ICONS, LOCATION_LABELS, RATING_ICONS } from "./icons";
  import {
    BRISTOL_TYPES,
    bristol_counts,
    clock_time,
    day_ticks,
    day_title,
    format_ago,
    format_clock,
    format_duration,
    HOUR_TICKS,
    per_day,
    per_hour,
    RATINGS,
    stats_of,
    type Profile,
    type Running,
    type Visit,
  } from "./log";

  interface Props {
    profile: Profile;
    visits: Visit[];
    running: Running | null;
    now: number;
    onstart: () => void;
    onstop: () => void;
    oncancel: () => void;
    onadd: () => void;
    onedit: (visit: Visit) => void;
  }

  let { profile, visits, running, now, onstart, onstop, oncancel, onadd, onedit }: Props = $props();

  const PAGE = 30;
  const DAYS = 30;
  let shown = $state(PAGE);

  const stats = $derived(stats_of(visits, now));
  const days = $derived(per_day(visits, now, DAYS));
  const hours = $derived(per_hour(visits));
  const bristol = $derived(bristol_counts(visits));
  const bristol_max = $derived(Math.max(1, ...bristol.types));
  const newest_first = $derived([...visits].reverse());

  const tiles = $derived([
    { label: "Today", value: String(stats.today) },
    { label: "This week", value: String(stats.week) },
    { label: "This month", value: String(stats.month) },
    { label: "Average time", value: stats.average === null ? "–" : format_duration(stats.average) },
    { label: "Streak", value: stats.streak === 1 ? "1 day" : `${stats.streak} days` },
    { label: "Last visit", value: stats.last ? `${format_ago(stats.last.start, now)}, ${clock_time(stats.last.start)}` : "–" },
  ]);
</script>

<div class="mx-auto grid max-w-4xl gap-6 p-4 @md:p-6">
  <div class="grid justify-items-center gap-4 rounded-2xl bg-background-light px-4 py-6 text-center ring-1 ring-foreground/8">
    <div class="flex items-center gap-3">
      <span class={cn("grid size-12 place-items-center rounded-full text-2xl", TINT[profile.color])} aria-hidden="true">{profile.emoji}</span>
      <div class="grid text-left">
        <span class="text-sm font-semibold">{profile.name}</span>
        <span class="text-2xs text-foreground/65">
          {#if running}On the throne since {clock_time(running.start)}{:else}{stats.today} today · {stats.total} in all{/if}
        </span>
      </div>
    </div>

    {#if running}
      <span class={cn("font-mono text-5xl leading-none font-medium tabular-nums", INK[profile.color])} role="timer">{format_clock(now - running.start)}</span>
      <Button variant="primary" size="lg" class="h-14 w-full max-w-xs rounded-xl text-base" onclick={onstop}><Stop weight="fill" />Stop and save</Button>
      <Button variant="quiet" size="sm" onclick={oncancel}><X />Cancel timer</Button>
    {:else}
      <Button variant="primary" size="lg" class="h-14 w-full max-w-xs rounded-xl text-base" onclick={onstart}><Play weight="fill" />Start</Button>
      <Button variant="quiet" size="sm" onclick={onadd}><Plus />Add past visit</Button>
    {/if}
  </div>

  {#if visits.length === 0}
    <p class="py-2 text-center text-ui text-foreground/65">No visits yet. Start the timer, or add one that already happened.</p>
  {:else}
    <div class="grid grid-cols-2 gap-2 @lg:grid-cols-3">
      {#each tiles as tile (tile.label)}
        <div class="rounded-lg bg-background-light px-3 py-2 ring-1 ring-foreground/8">
          <div class="text-2xs tracking-wide text-foreground/65 uppercase">{tile.label}</div>
          <div class="truncate font-mono text-sm tabular-nums">{tile.value}</div>
        </div>
      {/each}
    </div>

    <div class="grid gap-6 @3xl:grid-cols-2">
      <Section title="Visits per day" description="The last {DAYS} days.">
        <div class="p-3"><BarChart values={days.map((d) => d.count)} titles={days.map((d) => day_title(d.day, d.count))} ticks={day_ticks(days)} color={profile.color} label="Visits per day" /></div>
      </Section>

      <Section title="Time of day" description="When visits start, every visit counted.">
        <div class="p-3">
          <BarChart
            values={hours}
            titles={hours.map((count, hour) => `${String(hour).padStart(2, "0")}:00: ${count} ${count === 1 ? "visit" : "visits"}`)}
            ticks={HOUR_TICKS}
            color={profile.color}
            label="Visits by hour of day"
          />
        </div>
      </Section>
    </div>

    <Section title="Bristol types" description={bristol.unset ? `${bristol.unset} ${bristol.unset === 1 ? "visit has" : "visits have"} no type.` : "Every visit has a type."}>
      <ol class="grid gap-1.5 p-3">
        {#each BRISTOL_TYPES as entry, i (entry.type)}
          <li class="grid grid-cols-[1.25rem_minmax(0,9rem)_1fr_2rem] items-center gap-2 text-2xs @md:grid-cols-[1.25rem_11rem_1fr_2rem]">
            <span class="font-mono text-foreground/80">{entry.type}</span>
            <span class="truncate text-foreground/65">{entry.label}</span>
            <span class="h-3 min-w-0">
              {#if bristol.types[i] > 0}
                <span class={cn("block h-full rounded-sm", SWATCH[profile.color], "opacity-70")} style:width="{Math.max(4, (bristol.types[i] / bristol_max) * 100)}%"></span>
              {/if}
            </span>
            <span class="text-right font-mono tabular-nums">{bristol.types[i]}</span>
          </li>
        {/each}
      </ol>
    </Section>

    <Section title="Visits" description="Newest first. Click one to add details or fix it.">
      <ul class="p-1">
        {#each newest_first.slice(0, shown) as visit (visit.id)}
          {@const Rating = visit.rating ? RATING_ICONS[visit.rating] : null}
          {@const Where = visit.location ? LOCATION_ICONS[visit.location] : null}
          <li>
            <button
              type="button"
              class="flex min-h-10 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-foreground/6 focus-visible:outline-2 focus-visible:outline-cottontail pointer-coarse:min-h-12"
              onclick={() => onedit(visit)}
            >
              <span class="w-36 shrink-0 whitespace-nowrap font-mono text-2xs text-foreground/65 tabular-nums">{format_ago(visit.start, now)}, {clock_time(visit.start)}</span>
              <span class="flex min-w-0 flex-1 items-center gap-1.5 text-foreground/80">
                {#if visit.bristol}<span class="rounded-sm bg-foreground/8 px-1.5 font-mono text-2xs" title={BRISTOL_TYPES[visit.bristol - 1].label}>T{visit.bristol}</span>{/if}
                {#if Rating}<Rating class="size-4 shrink-0" aria-label={RATINGS[visit.rating! - 1].label} />{/if}
                {#if Where}<Where class="size-4 shrink-0" aria-label={LOCATION_LABELS[visit.location!]} />{/if}
                {#if visit.note}<span class="hidden min-w-0 truncate text-2xs @md:inline">{visit.note}</span><NotePencil class="size-4 shrink-0 @md:hidden" aria-label="Has a note" />{/if}
              </span>
              <span class="shrink-0 font-mono text-2xs tabular-nums">{format_duration(visit.duration)}</span>
            </button>
          </li>
        {/each}
      </ul>
      {#if visits.length > shown}
        <div class="flex justify-center pb-2">
          <Button variant="quiet" size="sm" onclick={() => (shown += PAGE)}><ClockCounterClockwise />Show older ({visits.length - shown} more)</Button>
        </div>
      {/if}
    </Section>
  {/if}
</div>
