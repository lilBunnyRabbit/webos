<script lang="ts">
  import { IconButton } from "$lib/core/components/ui";
  import { cn } from "$lib/core/utils";
  import { CaretRight, Plus } from "phosphor-svelte";
  import { TINT } from "$kit/components/badge-picker";
  import { clock_time, format_ago } from "../throne-log/log";
  import { today_count, type Entry, type Thing } from "./log";

  interface Props {
    things: Thing[];
    by_thing: Map<string, Entry[]>;
    now: number;
    onlog: (thing: Thing) => void;
    onopen: (thing: Thing) => void;
    onadd: () => void;
  }

  let { things, by_thing, now, onlog, onopen, onadd }: Props = $props();

  const tiles = $derived(
    things.map((thing) => {
      const entries = by_thing.get(thing.id) ?? [];
      const last = entries.at(-1);
      return { thing, today: today_count(entries, now), last: last ? `${format_ago(last.at, now)}, ${clock_time(last.at)}` : "Never" };
    })
  );
</script>

<div class="mx-auto max-w-4xl p-4 pb-24 @md:p-6 @md:pb-24">
  <ul class="grid grid-cols-2 gap-3 @lg:grid-cols-3 @3xl:grid-cols-4">
    {#each tiles as { thing, today, last } (thing.id)}
      <li class="relative">
        <button
          type="button"
          class="grid h-full w-full content-start gap-5 rounded-2xl bg-background-light p-4 text-left ring-1 ring-foreground/8 transition-[background-color,scale] duration-150 select-none hover:bg-background-lighter focus-visible:outline-2 focus-visible:outline-cottontail active:scale-[0.97] motion-reduce:active:scale-100"
          aria-label="Log {thing.name}, {today} today"
          onclick={() => onlog(thing)}
        >
          <span class={cn("grid size-12 place-items-center rounded-full text-2xl", TINT[thing.color])} aria-hidden="true">{thing.emoji}</span>
          <span class="grid min-w-0 gap-1">
            <span class="truncate text-sm font-semibold">{thing.name}</span>
            <span class="flex items-baseline gap-1.5">
              <span class="text-4xl leading-none font-semibold tabular-nums">{today}</span>
              <span class="text-ui text-foreground/65">today</span>
            </span>
          </span>
          <span class="grid min-w-0 gap-0.5">
            <span class="text-2xs text-foreground/65">Last time</span>
            <span class="text-ui">{last}</span>
          </span>
        </button>
        <IconButton label="Open {thing.name}" size="lg" class="absolute top-2 right-2 pointer-coarse:size-11" onclick={() => onopen(thing)}><CaretRight weight="bold" /></IconButton>
      </li>
    {/each}
    <li>
      <button
        type="button"
        class="grid h-full min-h-32 w-full place-content-center justify-items-center gap-2 rounded-2xl border border-dashed border-foreground/20 text-ui text-foreground/80 hover:bg-foreground/4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-cottontail"
        onclick={onadd}
      >
        <Plus weight="bold" class="size-5" />New thing
      </button>
    </li>
  </ul>
</div>
