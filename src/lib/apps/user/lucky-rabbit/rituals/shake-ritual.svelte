<script lang="ts">
  import { Button } from "$lib/core/components/ui";
  import { Vibrate as VibrateIcon } from "phosphor-svelte";
  import { now, record } from "../seed";
  import { request_motion } from "../support";

  let { charge = $bindable(0) }: { charge?: number } = $props();

  const GRAVITY = 9.81;
  const FULL_SHAKE = 12;
  const SECONDS = 2.5;
  const SILENT_MS = 2000;

  const samples: number[] = [];
  let status = $state<"idle" | "listening" | "denied" | "silent">("idle");
  let tilt = $state({ x: 0, y: 0 });
  let alive = true;
  let stop: (() => void) | null = null;

  $effect(() => () => {
    alive = false;
    stop?.();
  });

  export function collect(): number[] {
    return samples;
  }

  async function start() {
    const granted = await request_motion();
    if (!alive) return;
    if (!granted) {
      status = "denied";
      return;
    }
    status = "listening";
    let last = 0;
    let heard = false;
    const silent = setTimeout(() => {
      if (!heard) status = "silent";
    }, SILENT_MS);
    const on_motion = (event: DeviceMotionEvent) => {
      const gravity = event.accelerationIncludingGravity;
      if (gravity?.x == null || gravity.y == null || gravity.z == null) return;
      heard = true;
      const t = now();
      const own = event.acceleration;
      const force = own?.x != null && own.y != null && own.z != null ? Math.hypot(own.x, own.y, own.z) : Math.abs(Math.hypot(gravity.x, gravity.y, gravity.z) - GRAVITY);
      const rate = event.rotationRate;
      record(samples, t, gravity.x, gravity.y, gravity.z, force, rate?.alpha ?? 0, rate?.beta ?? 0, rate?.gamma ?? 0);
      const seconds = last ? Math.min(0.1, (t - last) / 1000) : 0;
      last = t;
      charge = Math.min(1, charge + (seconds * Math.min(1, force / FULL_SHAKE)) / SECONDS);
      tilt = { x: Math.max(-1, Math.min(1, gravity.x / GRAVITY)), y: Math.max(-1, Math.min(1, gravity.y / GRAVITY)) };
    };
    window.addEventListener("devicemotion", on_motion);
    stop = () => {
      clearTimeout(silent);
      window.removeEventListener("devicemotion", on_motion);
    };
  }
</script>

<div class="flex h-full w-full flex-col items-center justify-center gap-4 p-4 text-center">
  {#if status === "idle"}
    <VibrateIcon class="size-12 text-foreground/65" weight="duotone" />
    <Button variant="primary" onclick={start}>Start shaking</Button>
  {:else if status === "denied"}
    <p class="max-w-xs text-ui text-foreground/80">Motion was blocked. Allow motion and orientation for this site, then try again.</p>
    <Button onclick={start}>Try again</Button>
  {:else if status === "silent"}
    <p class="max-w-xs text-ui text-foreground/80">No motion sensor answered. Shake works on phones and tablets.</p>
  {:else}
    <span class="transition-transform duration-100" style:translate="{tilt.x * -24}px {tilt.y * 24}px">
      <VibrateIcon class="size-16 text-primary" weight="duotone" />
    </span>
    <p class="text-ui text-foreground/65">{charge < 1 ? "Shake harder for a faster charge" : "Charged. Cast when you're ready"}</p>
  {/if}
</div>
