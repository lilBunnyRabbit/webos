<script lang="ts">
  import { cn } from "$lib/core/utils";

  interface Props {
    values: number[];
    titles: string[];
    ticks: { at: number; text: string }[];
    format: (value: number) => string;
    label: string;
    class?: string;
  }

  let { values, titles, ticks, format, label, class: class_name }: Props = $props();

  const max = $derived(Math.max(0, ...values));
  const height = (value: number) => (max > 0 ? (value / max) * 100 : 0);
</script>

<!-- Bars stretch with the card (no aspect ratio kept), so labels live in HTML around the SVG and never stretch. -->
<div class={cn("grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1", class_name)}>
  <svg viewBox="0 0 {values.length} 100" preserveAspectRatio="none" class="h-28 w-full overflow-visible" role="img" aria-label={label}>
    <line x1="0" x2={values.length} y1="50" y2="50" class="stroke-foreground/10" vector-effect="non-scaling-stroke" stroke-dasharray="2 3" />
    <line x1="0" x2={values.length} y1="100" y2="100" class="stroke-foreground/20" vector-effect="non-scaling-stroke" />
    {#each values as value, i (i)}
      <rect x={i} y="0" width="1" height="100" class="fill-transparent hover:fill-foreground/5"><title>{titles[i]}</title></rect>
      {#if value > 0}
        <rect x={i + 0.18} y={100 - height(value)} width="0.64" height={height(value)} class="pointer-events-none fill-primary" />
      {/if}
    {/each}
  </svg>
  <div class="flex h-28 flex-col justify-between font-mono text-2xs whitespace-nowrap text-foreground/55 tabular-nums">
    <span>{format(max)}</span><span>{format(max / 2)}</span><span>{format(0)}</span>
  </div>
  <div class="relative h-4 font-mono text-2xs text-foreground/55 tabular-nums">
    {#each ticks as tick (tick.at)}
      <span class="absolute -translate-x-1/2 whitespace-nowrap" style:left="{((tick.at + 0.5) / values.length) * 100}%">{tick.text}</span>
    {/each}
  </div>
</div>
