<script lang="ts">
  import { now, record } from "../seed";

  let { charge = $bindable(0) }: { charge?: number } = $props();

  const FULL_AT = 8;
  const RING_MS = 600;

  interface Ring {
    id: number;
    x: number;
    y: number;
  }

  const samples: number[] = [];
  let taps = $state(0);
  let rings = $state<Ring[]>([]);
  let next_ring = 0;

  export function collect(): number[] {
    return samples;
  }

  function tap(x: number, y: number) {
    record(samples, now(), x, y);
    taps += 1;
    charge = Math.min(1, taps / FULL_AT);
    const ring = { id: next_ring++, x, y };
    rings = [...rings, ring];
    setTimeout(() => (rings = rings.filter((item) => item.id !== ring.id)), RING_MS);
  }

  function onpointerdown(event: PointerEvent) {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    tap((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
  }

  // A keyboard press arrives as a click with no pointer behind it.
  function onclick(event: MouseEvent) {
    if (event.detail === 0) tap(0.5, 0.5);
  }
</script>

<button type="button" class="relative h-full w-full touch-manipulation overflow-hidden rounded-xl outline-offset-2 select-none focus-visible:outline-2 focus-visible:outline-cottontail" aria-label="Tap pad, {taps} taps" {onpointerdown} {onclick}>
  {#each rings as ring (ring.id)}
    <span class="ring pointer-events-none absolute size-16 rounded-full border-2 border-primary" style:left="{ring.x * 100}%" style:top="{ring.y * 100}%"></span>
  {/each}
  <span class="pointer-events-none flex h-full flex-col items-center justify-center gap-1">
    <span class="font-mono text-3xl font-semibold text-foreground tabular-nums">{taps}</span>
    <span class="text-ui text-foreground/65">{taps < FULL_AT ? `Tap ${FULL_AT - taps} more` : "Keep going or cast"}</span>
  </span>
</button>

<style>
  .ring {
    translate: -50% -50%;
    animation: ring 600ms var(--ease-out) forwards;
  }

  @keyframes ring {
    from {
      scale: 0.3;
      opacity: 1;
    }
    to {
      scale: 1.6;
      opacity: 0;
    }
  }
</style>
