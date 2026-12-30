import { createTask, createTaskGroup } from "@lilbunnyrabbit/task-manager";
import kernel, {
  NotificationType,
  TaskJobStatus,
  type AppsService,
  type FilesService,
  type NotificationsService,
  type TaskContext,
  type TaskJob,
  type TaskReport,
  type TasksService,
} from "$lib/core/api";
import type { AppId } from "$lib/core/api/services/apps/type";
import { error_message, format_bytes } from "$lib/core/utils";
import { download_blob } from "$lib/core/utils/download";
import { item_at, join, remove_at, write_at, ZipExtractor, type ExtractResult } from "./files";
import { add_item, all_sources, archive_name, base_name, stem, unique_name, type CreateItem } from "./create";
import { Method, type StreamOptions } from "./format";
import { read_zip, type ZipEntry } from "./read";
import { write_zip, ZipWriter } from "./write";

// Explorer's Compress and Extract here are an OS feature, so their notifications come from it unless a caller names its app.
const SENDER: AppId = "file-explorer";

export interface RunOptions {
  app_id?: AppId;
  signal?: AbortSignal;
  on_job?: (job: TaskJob | null) => void;
}

interface Leftover {
  path: string;
  discard: () => Promise<void>;
}

const files = () => kernel.service<FilesService>("files");
const apps = () => kernel.service<AppsService>("apps");
const tasks = () => kernel.service<TasksService>("tasks");
const notifications = () => kernel.service<NotificationsService>("notifications");

async function discard(app_id: AppId, leftover: Leftover): Promise<void> {
  try {
    await leftover.discard();
    notifications().notify(app_id, { title: "Discarded", message: leftover.path });
  } catch (error) {
    notifications().notify(app_id, {
      type: NotificationType.ERROR,
      title: "Couldn't discard",
      message: error_message(error),
    });
  }
}

// A half-written archive or folder stays where it was written until the user picks Discard or Keep.
function failed(app_id: AppId, texts: { cancelled: string; failed: string }, leftover: () => Leftover | null) {
  return (error: unknown, cancelled: boolean): TaskReport => {
    const left = leftover();
    const lines = [cancelled ? null : error_message(error), left ? `Already written: ${left.path}` : null].filter(
      (line) => line !== null
    );
    return {
      title: cancelled ? texts.cancelled : texts.failed,
      message: lines.join(" · ") || undefined,
      actions: left
        ? [
            { label: "Discard", on_click: () => void discard(app_id, left) },
            { label: "Keep", on_click: () => {} },
          ]
        : [],
    };
  };
}

async function tracked<T>(job: TaskJob<T>, options: RunOptions): Promise<T | null> {
  options.on_job?.(job);
  try {
    return await job.done;
  } finally {
    options.on_job?.(null);
  }
}

export async function items_at(paths: string[]): Promise<CreateItem[]> {
  let items: CreateItem[] = [];
  for (const path of paths) {
    const item = await item_at(path);
    if (!item) throw new Error(`${path}: no such file or folder`);
    items = add_item(items, item);
  }
  return items;
}

export async function free_path(folder: string, name: string): Promise<string> {
  const directory = await files().get_directory(folder);
  if (!directory) throw new Error(`${folder}: no such folder`);
  const taken = new Set((await files().list(directory)).map((item) => item.name));
  return join(folder, unique_name(name, taken));
}

/** One task per picked file or folder, run in order: the writer appends entries one at a time. */
function pack_tasks(writer: ZipWriter, items: CreateItem[], context: TaskContext) {
  const total = items.reduce((sum, item) => sum + item.size, 0);
  let done = 0;
  return items.map((item) =>
    createTask<void, void>({
      name: item.directory ? `${item.name}/` : item.name,
      parse() {
        if (item.directory) return { status: `${item.files} ${item.files === 1 ? "file" : "files"} · ${format_bytes(item.size)}` };
        return { status: format_bytes(item.size) };
      },
      async execute() {
        let mine = 0;
        const stream: StreamOptions = {
          signal: context.signal,
          pace: context.pace,
          on_bytes: (bytes) => {
            mine += bytes;
            done += bytes;
            this.setProgress(item.size > 0 ? mine / item.size : 0);
            context.message(`${format_bytes(done)} of ${format_bytes(total)}`);
          },
        };
        for (const source of item.sources) await writer.add(source, stream);
        this.logger.info(`Packed ${item.sources.length} ${item.sources.length === 1 ? "entry" : "entries"}`);
      },
    })()
  );
}

/** Packs into an archive at `target`: the items' tasks, then one that writes it. */
export async function zip_items(items: CreateItem[], target: string, method: Method = Method.DEFLATE, options: RunOptions = {}): Promise<string | null> {
  const app_id = options.app_id ?? SENDER;
  const existed = (await files().get_file(target)) !== null;
  let leftover: Leftover | null = null;
  let size = 0;
  const job = tasks().run(
    app_id,
    (context) => {
      const writer = new ZipWriter(method);
      const write = createTask<void, string>({
        name: "Write archive",
        async execute() {
          leftover = null;
          context.message(`Writing ${base_name(target)}`);
          const zip = writer.finish();
          if (!existed) leftover = { path: target, discard: () => remove_at(target) };
          await write_at(target, zip);
          size = zip.size;
          context.message(null);
          this.logger.info(`${target} · ${format_bytes(zip.size)}`);
          return target;
        },
      });
      return createTaskGroup({ name: `Compress ${base_name(target)}`, tasks: () => [...pack_tasks(writer, items, context), write()] })();
    },
    {
      title: `Compressing ${base_name(target)}`,
      signal: options.signal,
      done: () => ({
        title: "Archive saved",
        message: `${target} · ${format_bytes(size)}`,
        actions: [{ label: "Open", on_click: () => void apps().open(target) }],
      }),
      failed: failed(app_id, { cancelled: "Compression cancelled", failed: "Couldn't create the archive" }, () => leftover),
    }
  );
  // The root is a group, which has no result of its own.
  await tracked(job, options);
  return job.status === TaskJobStatus.DONE ? target : null;
}

/** Below this a zip is done before a progress toast could be read, so it's packed without one. */
export const QUIET_ZIP_BYTES = 16 * 1024 * 1024;

export interface DownloadZipOptions extends RunOptions {
  method?: Method;
}

/** Packs in memory and hands the archive to the browser's downloads, a big one as a task. `false` when it didn't finish. */
export async function download_zip(items: CreateItem[], name: string, options: DownloadZipOptions = {}): Promise<boolean> {
  const method = options.method ?? Method.DEFLATE;
  const total = items.reduce((sum, item) => sum + item.size, 0);
  if (total < QUIET_ZIP_BYTES) {
    download_blob(await write_zip(all_sources(items), { method, signal: options.signal }), name);
    return true;
  }
  const job = tasks().run(
    options.app_id ?? SENDER,
    (context) => {
      const writer = new ZipWriter(method);
      const send = createTask<void, void>({
        name: "Download",
        async execute() {
          context.signal.throwIfAborted();
          const zip = writer.finish();
          download_blob(zip, name);
          this.logger.info(`${name} · ${format_bytes(zip.size)}`);
        },
      });
      return createTaskGroup({ name: `Zip ${name}`, tasks: () => [...pack_tasks(writer, items, context), send()] })();
    },
    {
      title: `Zipping ${name}`,
      signal: options.signal,
      done: () => null,
      failed: (error, cancelled) => ({
        title: cancelled ? "Download cancelled" : "Couldn't zip the files",
        message: cancelled ? undefined : error_message(error),
      }),
    }
  );
  await tracked(job, options);
  return job.status === TaskJobStatus.DONE;
}

export async function compress_into(paths: string[], folder: string): Promise<string | null> {
  const items = await items_at(paths);
  return zip_items(items, await free_path(folder, archive_name(items)));
}

/** The archive's top-level files and folders, in archive order, each with its entries. */
function top_level(entries: ZipEntry[]): { name: string; directory: boolean; entries: ZipEntry[]; size: number }[] {
  const groups = new Map<string, { name: string; directory: boolean; entries: ZipEntry[]; size: number }>();
  for (const entry of entries) {
    const name = entry.path[0];
    const group = groups.get(name) ?? { name, directory: false, entries: [], size: 0 };
    group.directory ||= entry.directory || entry.path.length > 1;
    group.entries.push(entry);
    group.size += entry.directory ? 0 : entry.size;
    groups.set(name, group);
  }
  return [...groups.values()];
}

/** "Create folder", then one task per top-level file or folder of the archive, in order. */
export async function extract_blob(blob: Blob, name: string, entries: ZipEntry[], folder: string, options: RunOptions = {}): Promise<ExtractResult | null> {
  const app_id = options.app_id ?? SENDER;
  const total = entries.reduce((sum, entry) => sum + (entry.directory ? 0 : entry.size), 0);
  let leftover: Leftover | null = null;
  let extractor: ZipExtractor | null = null;
  const job = tasks().run(
    app_id,
    (context) => {
      const current = new ZipExtractor(blob, folder, stem(name));
      extractor = current;
      let done = 0;
      const create = createTask<void, string>({
        name: "Create folder",
        async execute() {
          leftover = null;
          const path = await current.open();
          leftover = { path, discard: () => remove_at(path) };
          this.logger.info(path);
          return path;
        },
      });
      const extract = (group: ReturnType<typeof top_level>[number]) => {
        const files = group.entries.filter((entry) => !entry.directory).length;
        return createTask<void, void>({
          name: group.directory ? `${group.name}/` : group.name,
          parse() {
            if (group.directory) return { status: `${files} ${files === 1 ? "file" : "files"} · ${format_bytes(group.size)}` };
            return { status: format_bytes(group.size) };
          },
          async execute() {
            let mine = 0;
            const stream: StreamOptions = {
              signal: context.signal,
              pace: context.pace,
              on_bytes: (bytes) => {
                mine += bytes;
                done += bytes;
                this.setProgress(group.size > 0 ? mine / group.size : 0);
                context.message(`${format_bytes(done)} of ${format_bytes(total)}`);
              },
            };
            for (const entry of group.entries) {
              if (!(await current.add(entry, stream))) this.logger.warn(`Skipped ${entry.name} (encrypted or unsupported)`);
            }
            this.logger.info(`Extracted ${files} ${files === 1 ? "file" : "files"}`);
          },
        })();
      };
      return createTaskGroup({
        name: `Extract ${name}`,
        tasks: () => [create(), ...top_level(entries).map(extract)],
      })();
    },
    {
      title: `Extracting ${name}`,
      signal: options.signal,
      done: () => {
        const result = extractor!.result();
        return {
          title: `Extracted ${result.files} ${result.files === 1 ? "file" : "files"}`,
          message: `${result.path}${result.skipped.length ? ` · ${result.skipped.length} skipped (encrypted or unsupported)` : ""}`,
          actions: [{ label: "Show folder", on_click: () => apps().launch("file-explorer", { path: result.path }) }],
        };
      },
      failed: failed(app_id, { cancelled: "Extraction cancelled", failed: "Couldn't extract the archive" }, () => leftover),
    }
  );
  // The root is a group, which has no result of its own.
  await tracked(job, options);
  return job.status === TaskJobStatus.DONE && extractor ? (extractor as ZipExtractor).result() : null;
}

export async function extract_to(
  path: string,
  folder: string,
  options: RunOptions = {}
): Promise<ExtractResult | null> {
  const file = await files().get_file(path);
  if (!file) throw new Error(`${path}: no such file`);
  const archive = await read_zip(file);
  return extract_blob(file, base_name(path), archive.entries, folder, options);
}
