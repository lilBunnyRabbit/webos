<script lang="ts">
  import { cn } from "$lib/core/utils";
  import { STROKE, SWATCH } from "./colors";
  import type { ProfileColor } from "./log";

  interface Series {
    id: string;
    name: string;
    color: ProfileColor;
    values: number[];
  }

  interface Props {
    series: Series[];
    ticks: { at: number; text: string }[];
    label: string;
    class?: string;
  }

  let { series, ticks, label, class: class_name }: Props = $props();

  const length = $derived(Math.max(1, ...series.map((line) => line.values.length)));
  const max = $derived(Math.max(1, ...series.flatMap((line) => line.values)));
  const points = (values: number[]) => values.map((value, i) => `${i + 0.5},${100 - (value / max) * 96}`).join(" ");
</script>

<!-- Lines stretch with the card, so strokes keep their width (non-scaling) and labels live in HTML. -->
<div class={cn("grid gap-1", class_name)}>
  <div class="flex items-end gap-2">
    <svg viewBox="0 0 {length} 100" preserveAspectRatio="none" class="h-32 min-w-0 flex-1 overflow-visible" role="img" aria-label={label}>
      <line x1="0" x2={length} y1="52" y2="52" class="stroke-foreground/10" vector-effect="non-scaling-stroke" stroke-dasharray="2 3" />
      <line x1="0" x2={length} y1="100" y2="100" class="stroke-foreground/20" vector-effect="non-scaling-stroke" />
      {#each series as line (line.id)}
        <polyline
          points={points(line.values)}
          fill="none"
          class={STROKE[line.color]}
          stroke-width="2"
          stroke-linejoin="round"
          stroke-linecap="round"
          vector-effect="non-scaling-stroke"
        ><title>{line.name}</title></polyline>
      {/each}
    </svg>
    <div class="flex h-32 w-5 shrink-0 flex-col justify-between font-mono text-2xs text-foreground/55 tabular-nums">
      <span>{Number.isInteger(max) ? max : max.toFixed(1)}</span><span>0</span>
    </div>
  </div>
  <div class="relative mr-7 h-4 font-mono text-2xs text-foreground/55 tabular-nums">
    {#each ticks as tick (tick.at)}
      <span class="absolute -translate-x-1/2 whitespace-nowrap" style:left="{((tick.at + 0.5) / length) * 100}%">{tick.text}</span>
    {/each}
  </div>
  <ul class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-2xs text-foreground/80">
    {#each series as line (line.id)}
      <li class="flex items-center gap-1.5"><span class={cn("h-0.5 w-4 rounded-full", SWATCH[line.color])}></span>{line.name}</li>
    {/each}
  </ul>
</div>
