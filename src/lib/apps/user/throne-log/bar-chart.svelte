<script lang="ts">
  import { cn } from "$lib/core/utils";
  import { FILL } from "./colors";
  import type { ProfileColor } from "./log";

  interface Props {
    values: number[];
    titles: string[];
    ticks: { at: number; text: string }[];
    color: ProfileColor;
    label: string;
    class?: string;
  }

  let { values, titles, ticks, color, label, class: class_name }: Props = $props();

  const max = $derived(Math.max(1, ...values));
</script>

<!-- Bars stretch with the card (no aspect ratio kept), so labels live in HTML around the SVG and never stretch. -->
<div class={cn("grid gap-1", class_name)}>
  <div class="flex items-end gap-2">
    <svg viewBox="0 0 {values.length} 100" preserveAspectRatio="none" class="h-28 min-w-0 flex-1 overflow-visible" role="img" aria-label={label}>
      <line x1="0" x2={values.length} y1="50" y2="50" class="stroke-foreground/10" vector-effect="non-scaling-stroke" stroke-dasharray="2 3" />
      <line x1="0" x2={values.length} y1="100" y2="100" class="stroke-foreground/20" vector-effect="non-scaling-stroke" />
      {#each values as value, i (i)}
        <rect x={i} y="0" width="1" height="100" class="fill-transparent hover:fill-foreground/5"><title>{titles[i]}</title></rect>
        {#if value > 0}
          <rect x={i + 0.18} y={100 - (value / max) * 100} width="0.64" height={(value / max) * 100} class={cn(FILL[color], "pointer-events-none")} />
        {/if}
      {/each}
    </svg>
    <div class="flex h-28 w-5 shrink-0 flex-col justify-between font-mono text-2xs text-foreground/55 tabular-nums">
      <span>{max}</span><span>{max / 2 >= 1 && Number.isInteger(max / 2) ? max / 2 : ""}</span><span>0</span>
    </div>
  </div>
  <div class="relative mr-7 h-4 font-mono text-2xs text-foreground/55 tabular-nums">
    {#each ticks as tick (tick.at)}
      <span class="absolute -translate-x-1/2 whitespace-nowrap" style:left="{((tick.at + 0.5) / values.length) * 100}%">{tick.text}</span>
    {/each}
  </div>
</div>
