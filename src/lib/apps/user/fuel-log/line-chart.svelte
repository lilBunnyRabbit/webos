<script lang="ts">
  import { cn } from "$lib/core/utils";

  interface Props {
    values: number[];
    titles: string[];
    ticks: { at: number; text: string }[];
    level?: { value: number; label: string } | null;
    /** True where the line breaks before that point. */
    breaks?: boolean[];
    format: (value: number) => string;
    label: string;
    class?: string;
  }

  let { values, titles, ticks, level = null, breaks = [], format, label, class: class_name }: Props = $props();

  // The range hugs the data instead of starting at zero: consumption moves between 5 and 8, not 0 and 8.
  const range = $derived.by(() => {
    const all = level ? [...values, level.value] : values;
    const low = Math.min(...all);
    const high = Math.max(...all);
    const pad = (high - low || Math.abs(high) || 1) * 0.15;
    return { low: Math.max(0, low - pad), high: high + pad };
  });
  const y = (value: number) => 100 - ((value - range.low) / (range.high - range.low)) * 100;
  const runs = $derived.by(() => {
    const runs: number[][] = [];
    values.forEach((_, i) => {
      if (i === 0 || breaks[i]) runs.push([]);
      runs.at(-1)!.push(i);
    });
    return runs;
  });
  const lines = $derived(runs.filter((run) => run.length > 1).map((run) => run.map((i) => `${i + 0.5},${y(values[i])}`).join(" ")));
  // A lone point between two breaks has no line to draw; the stretched SVG would squash a circle, so it's an HTML dot.
  const dots = $derived(runs.filter((run) => run.length === 1).map(([i]) => i));
</script>

<!-- Lines stretch with the card, so strokes keep their width (non-scaling) and labels live in HTML. -->
<div class={cn("grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1", class_name)}>
  <div class="relative">
    <svg viewBox="0 0 {values.length} 100" preserveAspectRatio="none" class="h-32 w-full overflow-visible" role="img" aria-label={label}>
      <line x1="0" x2={values.length} y1="100" y2="100" class="stroke-foreground/20" vector-effect="non-scaling-stroke" />
      {#if level}
        <line x1="0" x2={values.length} y1={y(level.value)} y2={y(level.value)} class="stroke-foreground/45" vector-effect="non-scaling-stroke" stroke-dasharray="4 4"><title>{level.label}</title></line>
      {/if}
      {#each values as _, i (i)}
        <rect x={i} y="0" width="1" height="100" class="fill-transparent hover:fill-foreground/5"><title>{titles[i]}</title></rect>
      {/each}
      {#each lines as points, i (i)}
        <polyline {points} fill="none" class="pointer-events-none stroke-primary" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" />
      {/each}
    </svg>
    {#each dots as i (i)}
      <span
        class="pointer-events-none absolute size-1.5 -translate-1/2 rounded-full bg-primary"
        style:left="{((i + 0.5) / values.length) * 100}%"
        style:top="{y(values[i])}%"
      ></span>
    {/each}
  </div>
  <div class="flex h-32 flex-col justify-between font-mono text-2xs whitespace-nowrap text-foreground/55 tabular-nums">
    <span>{format(range.high)}</span><span>{format(range.low)}</span>
  </div>
  <div class="relative h-4 font-mono text-2xs text-foreground/55 tabular-nums">
    {#each ticks as tick (tick.at)}
      <span
        class={cn("absolute whitespace-nowrap", tick.at === 0 ? "" : tick.at === values.length - 1 ? "-translate-x-full" : "-translate-x-1/2")}
        style:left="{((tick.at + 0.5) / values.length) * 100}%">{tick.text}</span>
    {/each}
  </div>
  <span></span>
  {#if level}
    <p class="col-span-2 mt-1 flex items-center gap-1.5 text-2xs text-foreground/80">
      <span class="w-4 border-t border-dashed border-foreground/45"></span>{level.label}
    </p>
  {/if}
</div>
