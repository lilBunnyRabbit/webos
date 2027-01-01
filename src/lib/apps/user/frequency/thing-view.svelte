<script lang="ts">
  import { Button, Section } from "$lib/core/components/ui";
  import { cn } from "$lib/core/utils";
  import { BarChart } from "$kit/components/chart";
  import { CaretRight, ClockCounterClockwise, Plus } from "phosphor-svelte";
  import { TINT } from "$kit/components/badge-picker";
  import { clock_time, day_ticks, format_ago, HOUR_TICKS } from "../throne-log/log";
  import { date_of, format_average, format_day, format_times, history_of, per_day, per_hour, stats_of, type Entry, type Thing } from "./log";

  interface Props {
    thing: Thing;
    entries: Entry[];
    tracked: string[];
    now: number;
    onlog: () => void;
    onadd: () => void;
    onedit: (entry: Entry) => void;
  }

  let { thing, entries, tracked, now, onlog, onadd, onedit }: Props = $props();

  const PAGE = 30;
  const DAYS = 30;
  let shown = $state(PAGE);

  const stats = $derived(stats_of(thing, entries, tracked, now));
  const days = $derived(per_day(entries, now, DAYS));
  const hours = $derived(per_hour(entries));
  const history = $derived(history_of(entries, shown));

  const tiles = $derived([
    { label: "Today", value: String(stats.today), note: "so far" },
    {
      label: "Average per day",
      value: stats.average === null ? "–" : format_average(stats.average),
      note: stats.average === null ? "after the first full day" : `over ${stats.days} tracked ${stats.days === 1 ? "day" : "days"}`,
    },
    { label: "In all", value: String(stats.total), note: stats.total === 1 ? "entry" : "entries" },
    { label: "Last time", value: stats.last ? clock_time(stats.last.at) : "–", note: stats.last ? format_ago(stats.last.at, now) : "never" },
  ]);

  function heading(day: string): string {
    const ago = format_ago(date_of(day).getTime(), now);
    return ago === "Today" || ago === "Yesterday" ? ago : format_day(day, { weekday: "long", month: "long", day: "numeric" });
  }
</script>

<div class="mx-auto grid max-w-4xl gap-6 p-4 pb-24 @md:p-6 @md:pb-24">
  <div class="grid justify-items-center gap-4 rounded-2xl bg-background-light px-4 py-6 ring-1 ring-foreground/8">
    <span class={cn("grid size-14 place-items-center rounded-full text-3xl", TINT[thing.color])} aria-hidden="true">{thing.emoji}</span>
    <Button variant="primary" size="lg" class="h-14 w-full max-w-xs rounded-xl text-base" onclick={onlog}><Plus weight="bold" />Log now</Button>
    <Button variant="quiet" onclick={onadd}><ClockCounterClockwise />Add past</Button>
  </div>

  {#if entries.length === 0}
    <p class="py-2 text-center text-ui text-foreground/65">Nothing logged yet. Tap Log now each time it happens.</p>
  {:else}
    <dl class="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
      {#each tiles as tile (tile.label)}
        <div class="grid gap-1 rounded-xl bg-background-light p-4 ring-1 ring-foreground/8">
          <dt class="text-2xs text-foreground/65">{tile.label}</dt>
          <dd class="grid gap-0.5">
            <span class="text-2xl font-semibold tabular-nums">{tile.value}</span>
            <span class="text-2xs text-foreground/65">{tile.note}</span>
          </dd>
        </div>
      {/each}
    </dl>

    <div class="grid gap-6 @3xl:grid-cols-2">
      <Section title="Per day" description="The last {DAYS} days.">
        <div class="p-4">
          <BarChart
            values={days.map((each) => each.count)}
            titles={days.map((each) => `${format_day(each.day)}: ${format_times(each.count)}`)}
            ticks={day_ticks(days)}
            color={thing.color}
            label="{thing.name} per day"
          />
        </div>
      </Section>
      <Section title="Time of day" description="Every entry, by the hour.">
        <div class="p-4">
          <BarChart
            values={hours}
            titles={hours.map((count, hour) => `${String(hour).padStart(2, "0")}:00: ${format_times(count)}`)}
            ticks={HOUR_TICKS}
            color={thing.color}
            label="{thing.name} by hour of day"
          />
        </div>
      </Section>
    </div>

    <Section title="History" description="Newest first. Open an entry to change its time, add a note or delete it." flush>
      <ol class="grid gap-5">
        {#each history as group (group.day)}
          <li class="grid gap-2">
            <h3 class="px-0.5 text-ui font-medium text-foreground/80">{heading(group.day)}</h3>
            <ul class="divide-y divide-foreground/8 overflow-hidden rounded-xl bg-background-light ring-1 ring-foreground/8">
              {#each group.entries as entry (entry.id)}
                <li>
                  <button
                    type="button"
                    class="flex min-h-12 w-full items-center gap-4 px-4 py-3 text-left hover:bg-foreground/4 focus-visible:rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cottontail"
                    onclick={() => onedit(entry)}
                  >
                    <span class="shrink-0 text-base font-semibold tabular-nums">{clock_time(entry.at)}</span>
                    <span class="min-w-0 flex-1 text-ui wrap-anywhere whitespace-pre-line text-foreground/80">{entry.note}</span>
                    <CaretRight weight="bold" class="size-3.5 shrink-0 text-foreground/65" aria-hidden="true" />
                  </button>
                </li>
              {/each}
            </ul>
          </li>
        {/each}
      </ol>
      {#if entries.length > shown}
        <div class="flex justify-center pt-2">
          <Button variant="quiet" onclick={() => (shown += PAGE)}><ClockCounterClockwise />Show older ({entries.length - shown} more)</Button>
        </div>
      {/if}
    </Section>
  {/if}
</div>
