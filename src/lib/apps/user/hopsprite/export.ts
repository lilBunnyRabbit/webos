import { createTask, createTaskGroup, ExecutionMode } from "@lilbunnyrabbit/task-manager";
import kernel, { TaskJobStatus, type AppsService, type TasksService } from "$lib/core/api";
import { format_bytes } from "$lib/core/utils";
import { download_blob } from "$lib/core/utils/download";
import { composite } from "./composite";
import { gif_delays, gif_frame, gif_header, GIF_TRAILER, scale_indices, type GifHeader } from "$kit/utils/codecs/gif";
import { write_text } from "./io";
import type { Direction, Sprite } from "./model";
import { index_pixels } from "./quantize";
import { frame_sequence, type FrameRange } from "./sequence";
import { animated_svg, dedupe_frames, frame_body, static_svg, type AnimationStep } from "./svg";

export interface AnimationExport {
  scale: number;
  range: FrameRange;
  direction: Direction;
  loop: boolean;
}

export const MAX_GIF_SIDE = 4096;

export function gif_scales(sprite: Sprite, scales: readonly number[]): number[] {
  return scales.filter((scale) => scale === 1 || Math.max(sprite.width, sprite.height) * scale <= MAX_GIF_SIDE);
}

function same(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export function frame_svg(sprite: Sprite, frame: number, scale: number): string {
  return static_svg(composite(sprite, frame), sprite.width, sprite.height, scale);
}

export function frame_blob(sprite: Sprite, frame: number, scale: number): Blob {
  return new Blob([frame_svg(sprite, frame, scale)], { type: "image/svg+xml" });
}

export interface ExportFile {
  name: string;
  /** Where to write it, or `null` for a download: the blob is only returned. */
  target: string | null;
}

function export_done(title: string, { name, target }: ExportFile, blob: Blob) {
  return target
    ? { title, message: target, actions: [{ label: "Open", on_click: () => void kernel.service<AppsService>("apps").open(target) }] }
    : { title, message: name, actions: [{ label: "Download again", on_click: () => download_blob(blob, name) }] };
}

/** Resolves the SVG, or `null` when the export failed or was cancelled. */
export async function animation_svg(app_id: string, file: ExportFile, sprite: Sprite, options: AnimationExport): Promise<Blob | null> {
  const order = frame_sequence(options.range, options.direction);
  const { name, target } = file;
  let result: Blob | null = null;

  const job = kernel.service<TasksService>("tasks").run<void>(
    app_id,
    (context) => {
      const images: Uint8ClampedArray[] = [];
      const render = createTask<number, void>({
        name: "Frame",
        parse() {
          return { status: `Frame ${this.data + 1}` };
        },
        async execute(frame) {
          context.signal.throwIfAborted();
          images.push(composite(sprite, frame));
          this.setProgress(1);
          context.message(`Frame ${images.length} of ${order.length}`);
          await context.pace();
        },
      });
      const write = createTask<void, void>({
        name: "Write file",
        async execute() {
          context.signal.throwIfAborted();
          const firsts = dedupe_frames(images);
          const unique = [...new Set(firsts)];
          const slot = new Map(unique.map((first, i) => [first, i]));
          const bodies = unique.map((first) => frame_body(images[first], sprite.width, sprite.height));
          const steps: AnimationStep[] = order.map((frame, i) => ({ frame: slot.get(firsts[i])!, duration: sprite.frames[frame].duration }));
          this.logger.info(`${order.length} frames, ${unique.length} unique`);
          const svg = animated_svg({ width: sprite.width, height: sprite.height, scale: options.scale, bodies, steps, loop: options.loop });
          const blob = new Blob([svg], { type: "image/svg+xml" });
          if (target) await write_text(target, blob);
          result = blob;
          this.setProgress(1);
        },
      });
      return createTaskGroup({
        name: `Export ${name}`,
        mode: ExecutionMode.SEQUENTIAL,
        tasks: () => [...order.map((frame) => render(frame)), write()],
      })();
    },
    {
      title: `Exporting ${name}`,
      done: () => export_done("Animation exported", file, result!),
    }
  );
  await job.done;
  return job.status === TaskJobStatus.DONE ? result : null;
}

export interface GifExport {
  scale: number;
  order: number[];
  loop: boolean;
}

/** Indexes every frame against one growing palette, so the sprite's own colours keep their exact entries. */
export async function sprite_gif(app_id: string, file: ExportFile, sprite: Sprite, options: GifExport): Promise<Blob | null> {
  const { order, scale } = options;
  const { name, target } = file;
  let result: Blob | null = null;

  const job = kernel.service<TasksService>("tasks").run<void>(
    app_id,
    (context) => {
      let palette: string[] = [...sprite.palette];
      let approximated = 0;
      const frames: { indices: Uint8Array; duration: number }[] = [];
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      let header: GifHeader | null = null;

      const index = createTask<number, void>({
        name: "Frame",
        parse() {
          return { status: `Frame ${this.data + 1}` };
        },
        async execute(frame) {
          context.signal.throwIfAborted();
          const indexed = index_pixels(composite(sprite, frame), palette);
          palette = indexed.palette;
          approximated += indexed.approximated;
          const duration = sprite.frames[frame].duration;
          const previous = frames.at(-1);
          if (previous && same(previous.indices, indexed.data)) previous.duration += duration;
          else frames.push({ indices: indexed.data, duration });
          this.setProgress(1);
          context.message(`Frame ${frames.length} of ${order.length}`);
          await context.pace();
        },
      });
      const encode = createTask<void, void>({
        name: "Encode",
        async execute() {
          header = { width: sprite.width * scale, height: sprite.height * scale, palette, transparent: 0, loop: options.loop && frames.length > 1 };
          const delays = gif_delays(frames.map((frame) => frame.duration));
          this.logger.info(`${frames.length} frames after merging repeats, ${palette.length} colours`);
          if (approximated) this.logger.warn(`${approximated} blended colours didn't fit 256 and use the nearest one`);
          for (let i = 0; i < frames.length; i++) {
            context.signal.throwIfAborted();
            const indices = scale_indices(frames[i].indices, sprite.width, sprite.height, scale);
            chunks.push(gif_frame(header, { indices, delay: delays[i] }));
            this.setProgress((i + 1) / frames.length);
            context.message(`Encoding ${i + 1} of ${frames.length}`);
            await context.pace();
          }
        },
      });
      const write = createTask<void, void>({
        name: "Write file",
        async execute() {
          context.signal.throwIfAborted();
          const blob = new Blob([gif_header(header!), ...chunks, GIF_TRAILER], { type: "image/gif" });
          if (target) await write_text(target, blob);
          this.logger.info(`${target ? "Saved" : "Made"} ${format_bytes(blob.size)}`);
          result = blob;
          this.setProgress(1);
        },
      });
      return createTaskGroup({
        name: `Export ${name}`,
        mode: ExecutionMode.SEQUENTIAL,
        tasks: () => [...order.map((frame) => index(frame)), encode(), write()],
      })();
    },
    {
      title: `Exporting ${name}`,
      done: () => export_done("GIF exported", file, result!),
    }
  );
  await job.done;
  return job.status === TaskJobStatus.DONE ? result : null;
}
