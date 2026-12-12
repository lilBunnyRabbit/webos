<script lang="ts">
  import { Button } from "$lib/core/components/ui";
  import { Wind as WindIcon } from "phosphor-svelte";
  import { now, record } from "../seed";
  import { media_error } from "../support";

  let { charge = $bindable(0) }: { charge?: number } = $props();

  const BREATH_LEVEL = 0.02;
  const SECONDS = 3;
  const QUIET_RATE = 0.15;
  const SAMPLE_STEP = 32;

  const samples: number[] = [];
  let status = $state<"idle" | "starting" | "listening" | "error">("idle");
  let error = $state("");
  let level = $state(0);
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
    status = "starting";
    // Made before the permission prompt, while the click still counts as a gesture, so it doesn't start suspended.
    const audio = new AudioContext();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (reason) {
      void audio.close();
      error = media_error(reason, "microphone");
      status = "error";
      return;
    }
    if (!alive) {
      for (const track of stream.getTracks()) track.stop();
      void audio.close();
      return;
    }
    const analyser = audio.createAnalyser();
    analyser.fftSize = 512;
    audio.createMediaStreamSource(stream).connect(analyser);
    const wave = new Float32Array(analyser.fftSize);
    let frame = 0;
    let last = 0;
    const listen = () => {
      analyser.getFloatTimeDomainData(wave);
      const t = now();
      let sum = 0;
      for (const value of wave) sum += value * value;
      const rms = Math.sqrt(sum / wave.length);
      const picks: number[] = [];
      for (let i = 0; i < wave.length; i += SAMPLE_STEP) picks.push(wave[i]);
      record(samples, t, rms, ...picks);
      const seconds = last ? Math.min(0.1, (t - last) / 1000) : 0;
      last = t;
      charge = Math.min(1, charge + (seconds * (rms > BREATH_LEVEL ? 1 : QUIET_RATE)) / SECONDS);
      level = Math.min(1, rms * 12);
      frame = requestAnimationFrame(listen);
    };
    stop = () => {
      cancelAnimationFrame(frame);
      for (const track of stream.getTracks()) track.stop();
      void audio.close();
    };
    status = "listening";
    frame = requestAnimationFrame(listen);
  }
</script>

<div class="flex h-full w-full flex-col items-center justify-center gap-4 p-4 text-center">
  {#if status === "idle" || status === "starting"}
    <WindIcon class="size-12 text-foreground/65" weight="duotone" />
    <Button variant="primary" disabled={status === "starting"} onclick={start}>Start listening</Button>
  {:else if status === "error"}
    <p class="max-w-xs text-ui text-foreground/80">{error}</p>
    <Button onclick={start}>Try again</Button>
  {:else}
    <span class="grid size-32 place-items-center">
      <span class="col-start-1 row-start-1 size-32 rounded-full bg-primary/12 transition-transform duration-75" style:scale={0.35 + level * 0.65}></span>
      <WindIcon class="col-start-1 row-start-1 size-10 text-primary" weight="duotone" />
    </span>
    <p class="text-ui text-foreground/65">{charge < 1 ? "Breathe out slowly toward the microphone" : "Charged. Cast when you're ready"}</p>
  {/if}
</div>
