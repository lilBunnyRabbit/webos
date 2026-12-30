import { createTask, createTaskGroup } from "@lilbunnyrabbit/task-manager";
import kernel, {
  TaskJobStatus,
  type AppsService,
  type FilesService,
  type TaskContext,
  type TaskJob,
  type TasksService,
} from "$lib/core/api";
import type { AppId } from "$lib/core/api/services/apps/type";
import { error_message, format_bytes } from "$lib/core/utils";
import { download_blob } from "$lib/core/utils/download";
import { results_folder } from "$lib/core/utils/results-folder";
import { capture } from "$kit/utils/video/capture";
import { audio_slices, decode_audio, WebmEncoder, type VideoSetup } from "$kit/utils/video/encode";
import { can_encode_aac, Mp4Encoder } from "$kit/utils/video/mp4";
import { gif_local_frame, gif_start, GIF_TRAILER } from "./gif";
import {
  ClipFormat,
  fit_plan,
  fit_too_long,
  format_eta,
  format_mb,
  format_time,
  gif_playback_rate,
  gif_size,
  Output,
  output_name,
  scaled_size,
  video_bitrate,
  type OutputSize,
  type Range,
  type Size,
} from "$kit/utils/video/plan";
import type { FixedQuality } from "./kinds";
import { map_pixels, median_cut } from "$kit/utils/codecs/quantize";
import { OutputClock, PauseFilter, skip_size, skip_threshold, to_grey } from "./skip";

/** The frame rate clips are encoded at: the encoder's bitrate and the H.264 level are set for it. */
const CLIP_FPS = 30;

const files = () => kernel.service<FilesService>("files");
const child_path = (folder: string, name: string) => `${folder === "/" ? "" : folder}/${name}`;

export interface ClipSource {
  name: string;
  /** `null` for a dropped or pasted file; its output goes to Videos. */
  path: string | null;
  file: File;
  size: Size;
}

interface SkipSetting {
  /** Skip pauses at this sensitivity (0–100). A clip that skips them has no sound. */
  skip?: number;
}

/** Fit carries its target; `size` is then the largest it may use. */
export type ClipQuality = FixedQuality | { max_bytes: number };

export type ClipSettings =
  | ({
      output: typeof Output.CLIP;
      format: ClipFormat;
      size: OutputSize;
      quality: ClipQuality;
      audio: boolean;
    } & SkipSetting)
  | ({ output: typeof Output.GIF; fps: number; width: number; dither: boolean } & SkipSetting)
  | { output: typeof Output.AUDIO };

export interface ClipRun {
  app_id: AppId;
  source: ClipSource;
  range: Range;
  settings: ClipSettings;
  /** Folder and name to write; beside the source, or in Videos, by default. A taken name gets a free one. */
  target?: { folder: string; name: string };
  /** Writes nothing: the result only carries the file, for a download. */
  in_memory?: boolean;
  signal?: AbortSignal;
  on_job?: (job: TaskJob) => void;
}

export interface ClipResult {
  name: string;
  blob: Blob;
  /** `null` until it's written. */
  path: string | null;
  /** Seconds of the source part and of the output, when pauses were skipped. */
  length?: { source: number; output: number };
  /** Something the user should know about the file, like an MP4 saved without its sound. */
  note?: string;
}

export type ClipOutcome = { ok: true; result: ClipResult } | { ok: false; cancelled: boolean; error: string };

function result_name(run: ClipRun): string {
  const format = run.settings.output === Output.CLIP ? run.settings.format : undefined;
  return run.target?.name ?? output_name(run.source.name, run.settings.output, format);
}

/** Writes a made file, beside the video it came from (or in Videos) unless `folder` says where. */
export async function write_clip(source: string | null, name: string, blob: Blob, folder?: string): Promise<string> {
  const into = folder ?? (await results_folder(source, "Videos"));
  const directory = await files().get_directory(into);
  if (!directory) throw new Error(`${into}: no such folder`);
  const handle = await files().create_file(directory, name, { content: blob });
  return child_path(into, handle.name);
}

function progress_line(range: Range, time: number, started: number): string {
  const done = Math.max(0, time - range.from);
  const total = range.to - range.from;
  const elapsed = (performance.now() - started) / 1000;
  const eta = done > 0.25 ? format_eta((elapsed / done) * (total - done)) : "";
  return [`${format_time(done, 1)} of ${format_time(total, 1)}`, eta].filter(Boolean).join(" · ");
}

/** Decides per frame whether it shows something new, from a small grey copy. */
function pause_filter(source: Size, sensitivity: number): (picture: CanvasImageSource) => boolean {
  const size = skip_size(source);
  const draw = new OffscreenCanvas(size.width, size.height).getContext("2d", { willReadFrequently: true })!;
  // The default smoothing samples a few source pixels per output pixel, so a thin cursor or stroke can vanish.
  draw.imageSmoothingQuality = "high";
  const filter = new PauseFilter(skip_threshold(sensitivity));
  return (picture) => {
    draw.drawImage(picture, 0, 0, size.width, size.height);
    return filter.keep(to_grey(draw.getImageData(0, 0, size.width, size.height).data));
  };
}

interface Built {
  blob: Blob | null;
  length?: ClipResult["length"];
  note?: string;
}

interface Step {
  name: string;
  run: (task: { progress: (value: number) => void; log: (text: string) => void }) => Promise<void>;
}

function clip_encoding(
  source: Size,
  settings: { format: ClipFormat; size: OutputSize; quality: ClipQuality },
  seconds: number,
  audio: boolean
): { video: VideoSetup; audio_bps?: number } {
  const { quality } = settings;
  if (typeof quality === "string") {
    const size = scaled_size(source, settings.size);
    return { video: { ...size, bitrate: video_bitrate(size, quality, CLIP_FPS), framerate: CLIP_FPS } };
  }
  const plan = fit_plan({
    source,
    ceiling: settings.size,
    seconds,
    target_bytes: quality.max_bytes,
    audio,
    format: settings.format,
  });
  if (!plan.ok) throw new Error(fit_too_long(quality.max_bytes, plan.max_seconds));
  // Constant for Fit only: Low/Medium/High stay variable, so their clips don't grow.
  return {
    video: { ...plan.size, bitrate: plan.video_bps, framerate: CLIP_FPS, bitrate_mode: "constant" },
    audio_bps: plan.audio_bps,
  };
}

function clip_steps(
  run: ClipRun,
  context: TaskContext,
  out: Built,
  settings: { format: ClipFormat; size: OutputSize; quality: ClipQuality; audio: boolean } & SkipSetting
): Step[] {
  const { range, source } = run;
  const { quality } = settings;
  const mp4 = settings.format === ClipFormat.MP4;
  let audio: AudioBuffer | null = null;
  const steps: Step[] = [];
  if (settings.audio && settings.skip === undefined) {
    steps.push({
      name: "Read audio",
      async run(task) {
        context.signal.throwIfAborted();
        context.message("Reading the sound");
        audio = await decode_audio(source.file);
        task.log(audio ? `${audio.numberOfChannels} ch · ${format_time(audio.duration)}` : "No audio track");
        if (audio && mp4 && !(await can_encode_aac(Math.min(2, audio.numberOfChannels)))) {
          audio = null;
          out.note = "Saved without sound: this browser can't encode AAC";
          task.log(out.note);
        }
      },
    });
  }
  steps.push({
    name: "Encode video",
    async run(task) {
      context.signal.throwIfAborted();
      const channels = audio ? Math.min(2, audio.numberOfChannels) : 0;
      const { video, audio_bps } = clip_encoding(source.size, settings, range.to - range.from, channels > 0);
      const size = { width: video.width, height: video.height };
      const setup = { video, audio: channels ? { channels, bitrate: audio_bps } : undefined };
      if (video.bitrate_mode) task.log(`Fit · ${Math.round(video.bitrate / 1000)} + ${(audio_bps ?? 0) / 1000} kb/s`);
      const encoder = mp4 ? await Mp4Encoder.create(setup) : await WebmEncoder.create(setup);
      task.log(`${mp4 ? "MP4, H.264" : "WebM"} · ${size.width} × ${size.height}`);
      try {
        if (audio) for (const data of audio_slices(audio, range.from, range.to)) encoder.encode_audio(data);
        const resize = size.width !== source.size.width || size.height !== source.size.height;
        const canvas = resize ? new OffscreenCanvas(size.width, size.height) : null;
        const draw = canvas?.getContext("2d");
        if (draw) draw.imageSmoothingQuality = "high";
        const keep = settings.skip === undefined ? null : pause_filter(source.size, settings.skip);
        const clock = new OutputClock(range.from);
        let kept = 0;
        let next_slot = 0;
        const started = performance.now();
        const result = await capture({
          file: source.file,
          ...range,
          signal: context.signal,
          on_frame(video, time) {
            task.progress((time - range.from) / (range.to - range.from));
            context.message(progress_line(range, time, started));
            // A 60 fps source would outrun the level and bitrate set for CLIP_FPS. A frame left out never reaches the
            // clock, so the frame before it lasts until the next one and the length stays the same.
            if (mp4) {
              const slot = Math.floor((time - range.from) * CLIP_FPS + 1e-6);
              if (slot < next_slot) return;
              next_slot = slot + 1;
            }
            const at = clock.place(time, keep?.(video) ?? true);
            if (at === null) return;
            kept++;
            draw?.drawImage(video, 0, 0, size.width, size.height);
            encoder.encode_frame(canvas ?? video, Math.round(at * 1e6));
            if (encoder.busy) return encoder.drained();
          },
        });
        const length = clock.end(result.end);
        task.log(keep ? `${kept} of ${result.frames} frames kept` : `${result.frames} frames`);
        if (keep) out.length = { source: result.end - range.from, output: length };
        out.blob =
          encoder instanceof Mp4Encoder
            ? await encoder.finish(length * 1000, context.signal)
            : await encoder.finish(length * 1000);
        if (typeof quality === "object" && out.blob.size > quality.max_bytes) {
          const over = `Came out ${format_mb(out.blob.size)}, over ${format_mb(quality.max_bytes)}`;
          out.note = out.note ? `${out.note} · ${over}` : over;
          task.log(over);
        }
      } finally {
        encoder.close();
      }
    },
  });
  return steps;
}

function gif_steps(
  run: ClipRun,
  context: TaskContext,
  out: Built,
  settings: { fps: number; width: number; dither: boolean } & SkipSetting
): Step[] {
  const { range, source } = run;
  const size = gif_size(source.size, settings.width);
  return [
    {
      name: "Capture frames",
      async run(task) {
        context.signal.throwIfAborted();
        const canvas = new OffscreenCanvas(size.width, size.height);
        const draw = canvas.getContext("2d", { willReadFrequently: true })!;
        draw.imageSmoothingQuality = "high";
        const parts: Uint8Array<ArrayBuffer>[] = [gif_start(size.width, size.height)];
        const keep = settings.skip === undefined ? null : pause_filter(source.size, settings.skip);
        const clock = new OutputClock(0);
        let pending: { palette: Uint8Array; indices: Uint8Array } | null = null;
        let next_slot = 0;
        // Delays are rounded on a running total so the GIF's length doesn't drift from the clip's.
        let written_cs = 0;
        const flush = (until: number) => {
          if (!pending) return;
          const delay = Math.max(2, Math.round(until * 100) - written_cs);
          written_cs += delay;
          parts.push(gif_local_frame({ ...size, palette: pending.palette, indices: pending.indices, delay }));
        };
        const started = performance.now();
        const result = await capture({
          file: source.file,
          ...range,
          rate: gif_playback_rate(settings.fps),
          signal: context.signal,
          on_frame(video, time) {
            const slot = Math.floor((time - range.from) * settings.fps + 1e-6);
            if (slot < next_slot) return;
            next_slot = slot + 1;
            task.progress((time - range.from) / (range.to - range.from));
            context.message(progress_line(range, time, started));
            const at = clock.place(slot / settings.fps, keep?.(video) ?? true);
            if (at === null) return;
            draw.drawImage(video, 0, 0, size.width, size.height);
            const rgba = draw.getImageData(0, 0, size.width, size.height).data;
            return (async () => {
              await context.pace();
              const palette = median_cut(rgba, 256);
              const indices = map_pixels(rgba, size.width, size.height, palette, settings.dither);
              flush(at);
              pending = { palette, indices };
            })();
          },
        });
        const end_slot = Math.max(next_slot, Math.ceil((result.end - range.from) * settings.fps - 1e-6));
        const length = clock.end(end_slot / settings.fps);
        flush(length);
        if (keep) out.length = { source: result.end - range.from, output: length };
        task.log(`${parts.length - 1} frames · ${size.width} × ${size.height}`);
        out.blob = new Blob([...parts, GIF_TRAILER], { type: "image/gif" });
      },
    },
  ];
}

function audio_steps(run: ClipRun, context: TaskContext, out: Built): Step[] {
  const { range, source } = run;
  return [
    {
      name: "Encode audio",
      async run(task) {
        context.signal.throwIfAborted();
        context.message("Reading the sound");
        const audio = await decode_audio(source.file);
        if (!audio) throw new Error("This video has no sound");
        context.signal.throwIfAborted();
        const encoder = await WebmEncoder.create({ audio: { channels: Math.min(2, audio.numberOfChannels) } });
        try {
          const to = Math.min(range.to, audio.duration);
          for (const data of audio_slices(audio, range.from, to)) encoder.encode_audio(data);
          task.progress(0.9);
          out.blob = await encoder.finish((to - range.from) * 1000);
        } finally {
          encoder.close();
        }
      },
    },
  ];
}

function done_message(result: ClipResult): string {
  const parts = [result.path ?? result.name, format_bytes(result.blob.size)];
  if (result.length) parts.push(`${format_time(result.length.source, 1)} → ${format_time(result.length.output, 1)}`);
  if (result.note) parts.push(result.note);
  return parts.join(" · ");
}

const TITLES: Record<Output, string> = { clip: "Trimming", gif: "Making a GIF of", audio: "Extracting the sound of" };
const NOUNS: Record<Output, string> = { clip: "Clip", gif: "GIF", audio: "Sound" };

/** Outside the job, so the notification history holds a saved video's path and not its bytes. */
function saved_actions(path: string) {
  const download = async () => {
    const file = await files().get_file(path);
    if (file) download_blob(file, file.name);
  };
  return [
    { label: "Open", on_click: () => void kernel.service<AppsService>("apps").open(path) },
    { label: "Download", on_click: () => void download() },
  ];
}

export async function export_clip(run: ClipRun): Promise<ClipOutcome> {
  const { settings } = run;
  let result: ClipResult | null = null;
  const job = kernel.service<TasksService>("tasks").run(
    run.app_id,
    (context) => {
      const out: Built = { blob: null };
      const steps =
        settings.output === Output.CLIP
          ? clip_steps(run, context, out, settings)
          : settings.output === Output.GIF
            ? gif_steps(run, context, out, settings)
            : audio_steps(run, context, out);
      const tasks = [
        ...steps.map((step) =>
          createTask<void, void>({
            name: step.name,
            async execute() {
              await step.run({ progress: (value) => this.setProgress(value), log: (text) => this.logger.info(text) });
            },
          })
        ),
        createTask<void, void>({
          name: run.in_memory ? "Finish" : "Write file",
          async execute() {
            context.signal.throwIfAborted();
            const blob = out.blob!;
            const name = result_name(run);
            let path: string | null = null;
            if (!run.in_memory) {
              context.message(`Writing ${format_bytes(blob.size)}`);
              path = await write_clip(run.source.path, name, blob, run.target?.folder);
            }
            result = { name, blob, path, length: out.length, note: out.note };
            this.logger.info(`${path ?? name} · ${format_bytes(blob.size)}`);
          },
        }),
      ];
      return createTaskGroup({ name: TITLES[settings.output], tasks: () => tasks.map((task) => task()) })();
    },
    {
      title: `${TITLES[settings.output]} ${run.source.name}`,
      signal: run.signal,
      done: () => {
        const { path, name, blob } = result!;
        return {
          title: `${NOUNS[settings.output]} ${path === null ? "ready" : "saved"}`,
          message: done_message(result!),
          actions: path === null ? [{ label: "Download again", on_click: () => download_blob(blob, name) }] : saved_actions(path),
        };
      },
      failed: (error, cancelled) => ({
        title: cancelled ? "Cancelled" : `Couldn't make the ${settings.output === Output.CLIP ? "clip" : NOUNS[settings.output].replace("Sound", "sound")}`,
        message: cancelled ? "Nothing was saved" : error_message(error),
      }),
    }
  );
  run.on_job?.(job);
  await job.done;
  if (job.status === TaskJobStatus.DONE && result) return { ok: true, result };
  return { ok: false, cancelled: job.status === TaskJobStatus.CANCELLED, error: job.error ?? "failed" };
}
