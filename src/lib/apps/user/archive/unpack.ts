import { createTask } from "@lilbunnyrabbit/task-manager";
import kernel, { type TaskJob, type TasksService } from "$lib/core/api";
import type { AppId } from "$lib/core/api/services/apps/type";
import { error_message, format_bytes } from "$lib/core/utils";
import type { DownloadFile } from "$lib/core/utils/download";
import { unique_name } from "$lib/core/utils/zip/create";
import { Method, type StreamOptions } from "$lib/core/utils/zip/format";
import { QUIET_ZIP_BYTES } from "$lib/core/utils/zip/operations";
import { entry_blob, type ZipEntry } from "$lib/core/utils/zip/read";
import { ZipWriter } from "$lib/core/utils/zip/write";

export interface UnpackOptions {
  app_id: AppId;
  on_job: (job: TaskJob | null) => void;
}

/** One file as it is, several (and the folders among them) as one zip that keeps their paths. */
async function pack(blob: Blob, entries: ZipEntry[], zip_name: string, options: StreamOptions): Promise<DownloadFile> {
  const files = entries.filter((entry) => !entry.directory);
  if (files.length === 1) return { name: files[0].path.at(-1)!, blob: await entry_blob(blob, files[0], options) };

  const writer = new ZipWriter(Method.DEFLATE);
  const taken = new Set<string>();
  for (const entry of entries) {
    const name = unique_name(entry.path.join("/"), taken);
    taken.add(name);
    if (entry.directory) await writer.add({ name, directory: true, modified: entry.modified }, options);
    else await writer.add({ name, data: await entry_blob(blob, entry, options), modified: entry.modified }, options);
  }
  return { name: zip_name, blob: writer.finish() };
}

/** Readable entries as one download. A big one is a task from the first byte read; `null` when that didn't finish. */
export async function unpack(blob: Blob, entries: ZipEntry[], zip_name: string, { app_id, on_job }: UnpackOptions): Promise<DownloadFile | null> {
  const files = entries.filter((entry) => !entry.directory);
  const size = files.reduce((sum, entry) => sum + entry.size, 0);
  if (size < QUIET_ZIP_BYTES) return pack(blob, entries, zip_name, {});

  // Several files are read once to unpack them and once more to pack them.
  const total = files.length === 1 ? size : size * 2;
  const name = files.length === 1 ? files[0].path.at(-1)! : `${files.length} files`;
  const job = kernel.service<TasksService>("tasks").run<DownloadFile>(
    app_id,
    (context) =>
      createTask<void, DownloadFile>({
        name: `Unpack ${name}`,
        execute() {
          let done = 0;
          return pack(blob, entries, zip_name, {
            signal: context.signal,
            pace: context.pace,
            on_bytes: (bytes) => {
              done += bytes;
              this.setProgress(done / total);
              context.message(`${format_bytes((done / total) * size)} of ${format_bytes(size)}`);
            },
          });
        },
      })(),
    {
      title: `Unpacking ${name}`,
      done: () => null,
      failed: (error, cancelled) => ({
        title: cancelled ? "Download cancelled" : "Couldn't unpack the files",
        message: cancelled ? undefined : error_message(error),
      }),
    }
  );
  on_job(job);
  try {
    return await job.done;
  } finally {
    on_job(null);
  }
}
