<script lang="ts">
  import { cn } from "$lib/core/utils";
  import ChartTicks from "./chart-ticks.svelte";
  import { STROKE, SWATCH } from "./colors";
  import type { ChartLevel, ChartSeries, ChartTick } from "./type";

  interface Props {
    series: ChartSeries[];
    ticks: ChartTick[];
    /** What the chart shows, for screen readers. */
    label: string;
    /** One per point, shown on hover. Without them, hovering a line names its series. */
    titles?: string[];
    /** A dashed reference line, named in the legend. */
    level?: ChartLevel | null;
    /** Off, the range hugs the data: right for values that move between 5 and 8, not 0 and 8. */
    from_zero?: boolean;
    format?: (value: number) => string;
    class?: string;
  }

  let {
    series,
    ticks,
    label,
    titles,
    level = null,
    from_zero = true,
    format = (value) => (Number.isInteger(value) ? String(value) : value.toFixed(1)),
    class: class_name,
  }: Props = $props();

  const length = $derived(Math.max(1, ...series.map((line) => line.values.length)));
  const range = $derived.by(() => {
    const all = series.flatMap((line) => line.values);
    if (level) all.push(level.value);
    if (from_zero) {
      const max = Math.max(1, ...all);
      return { low: 0, high: max / 0.96, top: max };
    }
    const low = Math.min(...all);
    const high = Math.max(...all);
    const pad = (high - low || Math.abs(high) || 1) * 0.15;
    return { low: Math.max(0, low - pad), high: high + pad, top: high + pad };
  });
  const y = (value: number) => 100 - ((value - range.low) / (range.high - range.low)) * 100;

  function runs_of({ values, breaks }: ChartSeries): number[][] {
    const runs: number[][] = [];
    values.forEach((_, i) => {
      if (i === 0 || breaks?.[i]) runs.push([]);
      runs.at(-1)!.push(i);
    });
    return runs;
  }

  const drawn = $derived(
    series.map((line) => {
      const runs = runs_of(line);
      return {
        line,
        paths: runs.filter((run) => run.length > 1).map((run) => run.map((i) => `${i + 0.5},${y(line.values[i])}`).join(" ")),
        // A lone point between two breaks has no line to draw; the stretched SVG would squash a circle, so it's an HTML dot.
        dots: runs.filter((run) => run.length === 1).map(([i]) => i),
      };
    })
  );
</script>

<!-- Lines stretch with the card, so strokes keep their width (non-scaling) and labels live in HTML. -->
<div class={cn("grid grid-cols-[minmax(0,1fr)_auto] content-start gap-x-2 gap-y-1", class_name)}>
  <div class="relative">
    <svg viewBox="0 0 {length} 100" preserveAspectRatio="none" class="h-32 w-full overflow-visible" role="img" aria-label={label}>
      {#if from_zero}
        <line x1="0" x2={length} y1="52" y2="52" class="stroke-foreground/10" vector-effect="non-scaling-stroke" stroke-dasharray="2 3" />
      {/if}
      <line x1="0" x2={length} y1="100" y2="100" class="stroke-foreground/20" vector-effect="non-scaling-stroke" />
      {#if level}
        <line x1="0" x2={length} y1={y(level.value)} y2={y(level.value)} class="stroke-foreground/45" vector-effect="non-scaling-stroke" stroke-dasharray="4 4"><title>{level.label}</title></line>
      {/if}
      {#each titles ?? [] as title, i (i)}
        <rect x={i} y="0" width="1" height="100" class="fill-transparent hover:fill-foreground/5"><title>{title}</title></rect>
      {/each}
      {#each drawn as { line, paths } (line.id)}
        {#each paths as points, i (i)}
          <polyline
            {points}
            fill="none"
            class={cn(STROKE[line.color], titles && "pointer-events-none")}
            stroke-width="2"
            stroke-linejoin="round"
            stroke-linecap="round"
            vector-effect="non-scaling-stroke"
          ><title>{line.name}</title></polyline>
        {/each}
      {/each}
    </svg>
    {#each drawn as { line, dots } (line.id)}
      {#each dots as i (i)}
        <span
          class={cn("pointer-events-none absolute size-1.5 -translate-1/2 rounded-full", SWATCH[line.color])}
          style:left="{((i + 0.5) / length) * 100}%"
          style:top="{y(line.values[i])}%"
        ></span>
      {/each}
    {/each}
  </div>
  <div class="flex h-32 min-w-5 flex-col justify-between font-mono text-2xs whitespace-nowrap text-foreground/55 tabular-nums">
    <span>{format(range.top)}</span><span>{format(range.low)}</span>
  </div>
  <ChartTicks {ticks} {length} />
  {#if series.length > 1 || level}
    <ul class="col-span-2 mt-1 flex flex-wrap gap-x-4 gap-y-1 text-2xs text-foreground/80">
      {#if series.length > 1}
        {#each series as line (line.id)}
          <li class="flex items-center gap-1.5"><span class={cn("h-0.5 w-4 rounded-full", SWATCH[line.color])}></span>{line.name}</li>
        {/each}
      {/if}
      {#if level}
        <li class="flex items-center gap-1.5"><span class="w-4 border-t border-dashed border-foreground/45"></span>{level.label}</li>
      {/if}
    </ul>
  {/if}
</div>
