<script lang="ts">
  import { IconButton, Section } from "$lib/core/components/ui";
  import { cn } from "$lib/core/utils";
  import { Play, Stop } from "phosphor-svelte";
  import { LineChart } from "$kit/components/chart";
  import { TINT } from "$kit/components/badge-picker";
  import { INK } from "./colors";
  import { day_ticks, format_clock, format_duration, HOUR_TICKS, per_day, per_hour, rolling_per_day, running_of, stats_of, visits_of, type LogFile, type Profile } from "./log";

  interface Props {
    file: LogFile;
    now: number;
    onopen: (profile: Profile) => void;
    onstart: (profile: Profile) => void;
    onstop: (profile: Profile) => void;
  }

  let { file, now, onopen, onstart, onstop }: Props = $props();

  const DAYS = 30;

  const rows = $derived(
    file.profiles.map((profile) => {
      const visits = visits_of(file, profile.id);
      return { profile, visits, stats: stats_of(visits, now), running: running_of(file, profile.id) };
    })
  );
  const day_series = $derived(rows.map(({ profile, visits }) => ({ id: profile.id, name: profile.name, color: profile.color, values: rolling_per_day(visits, now, DAYS) })));
  const hour_series = $derived(rows.map(({ profile, visits }) => ({ id: profile.id, name: profile.name, color: profile.color, values: per_hour(visits) })));
  const ticks = $derived(day_ticks(per_day([], now, DAYS)));
  const any_visits = $derived(file.visits.length > 0);
</script>

<div class="mx-auto grid max-w-4xl gap-6 p-4 @md:p-6">
  <ul class="grid gap-2 @lg:grid-cols-2 @3xl:grid-cols-3">
    {#each rows as row (row.profile.id)}
      <li class="flex items-center gap-1 rounded-xl bg-background-light pr-2 ring-1 ring-foreground/8 transition-colors hover:ring-foreground/20">
        <button
          type="button"
          class="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-cottontail"
          onclick={() => onopen(row.profile)}
        >
          <span class={cn("grid size-10 shrink-0 place-items-center rounded-full text-xl", TINT[row.profile.color])} aria-hidden="true">{row.profile.emoji}</span>
          <span class="grid min-w-0">
            <span class="truncate text-ui font-medium">{row.profile.name}</span>
            {#if row.running}
              <span class={cn("font-mono text-sm tabular-nums", INK[row.profile.color])}>{format_clock(now - row.running.start)}</span>
            {:else}
              <span class="truncate font-mono text-2xs text-foreground/65 tabular-nums">{row.stats.today} today · {row.stats.week} this week</span>
            {/if}
          </span>
        </button>
        {#if row.running}
          <IconButton label="Stop and save for {row.profile.name}" variant="primary" onclick={() => onstop(row.profile)}><Stop weight="fill" /></IconButton>
        {:else}
          <IconButton label="Start for {row.profile.name}" onclick={() => onstart(row.profile)}><Play weight="fill" /></IconButton>
        {/if}
      </li>
    {/each}
  </ul>

  {#if any_visits}
    <div class="grid gap-6 @3xl:grid-cols-2">
      <Section title="Visits per day" description="A 7-day average over the last {DAYS} days, every profile.">
        <div class="p-3"><LineChart series={day_series} {ticks} label="Visits per day by profile" /></div>
      </Section>
      <Section title="Time of day" description="When visits start, every profile.">
        <div class="p-3"><LineChart series={hour_series} ticks={HOUR_TICKS} label="Visits by hour of day by profile" /></div>
      </Section>
    </div>

    <Section title="Side by side">
      <table class="w-full text-ui">
        <thead>
          <tr class="text-2xs tracking-wide text-foreground/65 uppercase">
            <th class="px-3 py-2 text-left font-medium">Profile</th>
            <th class="px-2 py-2 text-right font-medium">Today</th>
            <th class="px-2 py-2 text-right font-medium">Week</th>
            <th class="hidden px-2 py-2 text-right font-medium @md:table-cell">Month</th>
            <th class="px-2 py-2 text-right font-medium">Average</th>
            <th class="hidden px-3 py-2 text-right font-medium @md:table-cell">Streak</th>
          </tr>
        </thead>
        <tbody>
          {#each rows as row (row.profile.id)}
            <tr class="border-t border-foreground/8">
              <td class="max-w-0 truncate px-3 py-2"><span aria-hidden="true">{row.profile.emoji}</span> {row.profile.name}</td>
              <td class="px-2 py-2 text-right font-mono text-2xs tabular-nums">{row.stats.today}</td>
              <td class="px-2 py-2 text-right font-mono text-2xs tabular-nums">{row.stats.week}</td>
              <td class="hidden px-2 py-2 text-right font-mono text-2xs tabular-nums @md:table-cell">{row.stats.month}</td>
              <td class="px-2 py-2 text-right font-mono text-2xs whitespace-nowrap tabular-nums">{row.stats.average === null ? "–" : format_duration(row.stats.average)}</td>
              <td class="hidden px-3 py-2 text-right font-mono text-2xs tabular-nums @md:table-cell">{row.stats.streak}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </Section>
  {:else}
    <p class="py-2 text-center text-ui text-foreground/65">No visits yet. Once there are some, every profile shows up here side by side.</p>
  {/if}
</div>
