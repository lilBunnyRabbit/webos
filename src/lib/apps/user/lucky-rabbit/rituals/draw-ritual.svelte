<script lang="ts">
  import { now, record } from "../seed";

  let { charge = $bindable(0) }: { charge?: number } = $props();

  interface Point {
    x: number;
    y: number;
  }

  const samples: number[] = [];
  const strokes: Point[][] = [];
  let length = $state(0);
  let size = { width: 0, height: 0 };
  let context: CanvasRenderingContext2D | null = null;
  // One finger draws; a second one on the pad is ignored instead of splicing its moves into the stroke.
  let pointer: number | null = null;

  export function collect(): number[] {
    return samples;
  }

  function redraw(canvas: HTMLCanvasElement) {
    if (!context) return;
    const scale = devicePixelRatio;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, size.width, size.height);
    context.strokeStyle = getComputedStyle(canvas).color;
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
    for (const stroke of strokes) {
      context.beginPath();
      context.moveTo(stroke[0].x * size.width - 0.01, stroke[0].y * size.height);
      for (const point of stroke) context.lineTo(point.x * size.width, point.y * size.height);
      context.stroke();
    }
  }

  function surface(canvas: HTMLCanvasElement) {
    context = canvas.getContext("2d");
    const observer = new ResizeObserver(([entry]) => {
      size = { width: entry.contentRect.width, height: entry.contentRect.height };
      canvas.width = Math.round(size.width * devicePixelRatio);
      canvas.height = Math.round(size.height * devicePixelRatio);
      redraw(canvas);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }

  function add_point(event: PointerEvent) {
    const canvas = event.currentTarget as HTMLCanvasElement;
    const point = { x: event.offsetX / size.width, y: event.offsetY / size.height };
    const stroke = strokes[strokes.length - 1];
    const last = stroke[stroke.length - 1];
    if (last) length += Math.hypot((point.x - last.x) * size.width, (point.y - last.y) * size.height);
    stroke.push(point);
    charge = Math.min(1, length / (1.5 * (Math.hypot(size.width, size.height) || 1)));
    record(samples, now(), point.x, point.y, event.pressure);
    if (!context) return;
    const from = last ?? { x: point.x - 0.0001, y: point.y };
    context.strokeStyle = getComputedStyle(canvas).color;
    context.beginPath();
    context.moveTo(from.x * size.width, from.y * size.height);
    context.lineTo(point.x * size.width, point.y * size.height);
    context.stroke();
  }

  function start(event: PointerEvent) {
    if (event.button !== 0 || pointer !== null) return;
    (event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    strokes.push([]);
    add_point(event);
  }

  function move(event: PointerEvent) {
    if (event.pointerId === pointer) add_point(event);
  }

  function end(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    pointer = null;
    record(samples, now(), -1, -1, 0);
  }
</script>

<div class="relative h-full w-full">
  <canvas
    class="absolute inset-0 h-full w-full cursor-crosshair touch-none text-primary"
    aria-label="Drawing pad"
    {@attach surface}
    onpointerdown={start}
    onpointermove={move}
    onlostpointercapture={end}
  ></canvas>
  {#if length === 0}
    <p class="pointer-events-none absolute inset-0 grid place-items-center text-ui text-foreground/65">Scribble here</p>
  {/if}
</div>
