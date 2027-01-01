<script lang="ts">
  import { cn } from "$lib/core/utils";
  import type { ChartTick } from "./type";

  interface Props {
    ticks: ChartTick[];
    length: number;
  }

  let { ticks, length }: Props = $props();

  const SHIFT = { start: "", center: "-translate-x-1/2", end: "-translate-x-full" };
</script>

<div class="relative h-4 font-mono text-2xs text-foreground/55 tabular-nums">
  {#each ticks as tick (tick.at)}
    <span class={cn("absolute whitespace-nowrap", SHIFT[tick.align ?? "center"])} style:left="{((tick.at + 0.5) / length) * 100}%">{tick.text}</span>
  {/each}
</div>
