<script lang="ts">
  import { cn } from "$lib/core/utils";
  import ChartTicks from "./chart-ticks.svelte";
  import { FILL } from "./colors";
  import type { ChartColor, ChartTick } from "./type";

  interface Props {
    values: number[];
    /** One per value, shown on hover. */
    titles: string[];
    ticks: ChartTick[];
    /** What the chart shows, for screen readers. */
    label: string;
    color?: ChartColor;
    /** The axis labels. The default suits counts: whole numbers, and nothing at a middle that isn't one. */
    format?: (value: number) => string;
    class?: string;
  }

  let {
    values,
    titles,
    ticks,
    label,
    color = "primary",
    format = (value) => (Number.isInteger(value) ? String(value) : ""),
    class: class_name,
  }: Props = $props();

  const max = $derived(Math.max(0, ...values) || 1);
</script>

<!-- Bars stretch with the card (no aspect ratio kept), so labels live in HTML around the SVG and never stretch. -->
<div class={cn("grid grid-cols-[minmax(0,1fr)_auto] content-start gap-x-2 gap-y-1", class_name)}>
  <svg viewBox="0 0 {values.length} 100" preserveAspectRatio="none" class="h-28 w-full overflow-visible" role="img" aria-label={label}>
    <line x1="0" x2={values.length} y1="50" y2="50" class="stroke-foreground/10" vector-effect="non-scaling-stroke" stroke-dasharray="2 3" />
    <line x1="0" x2={values.length} y1="100" y2="100" class="stroke-foreground/20" vector-effect="non-scaling-stroke" />
    {#each values as value, i (i)}
      <rect x={i} y="0" width="1" height="100" class="fill-transparent hover:fill-foreground/5"><title>{titles[i]}</title></rect>
      {#if value > 0}
        <rect x={i + 0.18} y={100 - (value / max) * 100} width="0.64" height={(value / max) * 100} class={cn(FILL[color], "pointer-events-none")} />
      {/if}
    {/each}
  </svg>
  <div class="flex h-28 min-w-5 flex-col justify-between font-mono text-2xs whitespace-nowrap text-foreground/55 tabular-nums">
    <span>{format(max)}</span><span>{format(max / 2)}</span><span>{format(0)}</span>
  </div>
  <ChartTicks {ticks} length={values.length} />
</div>
