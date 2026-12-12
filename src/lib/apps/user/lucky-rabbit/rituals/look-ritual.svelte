<script lang="ts">
  import { Button } from "$lib/core/components/ui";
  import { Eye as EyeIcon } from "phosphor-svelte";
  import { now, record } from "../seed";
  import { media_error } from "../support";

  let { charge = $bindable(0) }: { charge?: number } = $props();

  const SECONDS = 2.5;
  const FRAME_MS = 100;
  const GRID = { width: 16, height: 12 };

  const samples: number[] = [];
  let status = $state<"idle" | "starting" | "watching" | "error">("idle");
  let error = $state("");
  let video = $state<HTMLVideoElement | null>(null);
  let stream = $state.raw<MediaStream | null>(null);
  let alive = true;
  let stop: (() => void) | null = null;

  $effect(() => () => {
    alive = false;
    stop?.();
  });

  $effect(() => {
    if (video && stream) video.srcObject = stream;
  });

  export function collect(): number[] {
    return samples;
  }

  async function start() {
    status = "starting";
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } } });
    } catch (reason) {
      error = media_error(reason, "camera");
      status = "error";
      return;
    }
    if (!alive) {
      for (const track of media.getTracks()) track.stop();
      return;
    }
    stream = media;
    status = "watching";
    const canvas = new OffscreenCanvas(GRID.width, GRID.height);
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    let last = 0;
    const timer = setInterval(() => {
      if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      context.drawImage(video, 0, 0, GRID.width, GRID.height);
      const { data } = context.getImageData(0, 0, GRID.width, GRID.height);
      const t = now();
      const lumas: number[] = [];
      for (let i = 0; i < data.length; i += 4) lumas.push(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
      record(samples, t, ...lumas);
      const seconds = last ? Math.min(0.5, (t - last) / 1000) : 0;
      last = t;
      charge = Math.min(1, charge + seconds / SECONDS);
    }, FRAME_MS);
    stop = () => {
      clearInterval(timer);
      for (const track of media.getTracks()) track.stop();
    };
  }
</script>

<div class="flex h-full w-full flex-col items-center justify-center gap-4 p-4 text-center">
  {#if status === "idle" || status === "starting"}
    <EyeIcon class="size-12 text-foreground/65" weight="duotone" />
    <Button variant="primary" disabled={status === "starting"} onclick={start}>Open the camera</Button>
  {:else if status === "error"}
    <p class="max-w-xs text-ui text-foreground/80">{error}</p>
    <Button onclick={start}>Try again</Button>
  {:else}
    <!-- svelte-ignore a11y_media_has_caption -->
    <video bind:this={video} class="aspect-square w-40 max-w-full -scale-x-100 rounded-full bg-background-darkest object-cover ring-2 ring-primary/40 @md:w-48" autoplay muted playsinline></video>
    <p class="text-ui text-foreground/65">{charge < 1 ? "Look into the camera and hold still" : "Charged. Cast when you're ready"}</p>
  {/if}
</div>
