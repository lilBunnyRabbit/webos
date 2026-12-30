import { createTask } from "@lilbunnyrabbit/task-manager";
import kernel, { type TaskJob, type TasksService } from "$lib/core/api";
import type { AppId } from "$lib/core/api/services/apps/type";
import { error_message, format_bytes } from "$lib/core/utils";
import { all_sources, type CreateItem } from "$lib/core/utils/zip/create";
import type { Method } from "$lib/core/utils/zip/format";
import { write_zip } from "$lib/core/utils/zip/write";

export interface ZipRun {
  app_id: AppId;
  on_job: (job: TaskJob | null) => void;
}

/** Below this a zip is done before a progress toast could be read, so it's packed without one. */
const QUIET_BYTES = 16 * 1024 * 1024;

/** The archive as a Blob, for a download: nothing goes to OPFS. A big one runs as a task; `null` when that didn't finish. */
export async function zip_in_memory(items: CreateItem[], name: string, method: Method, { app_id, on_job }: ZipRun): Promise<Blob | null> {
  const sources = all_sources(items);
  const total = items.reduce((sum, item) => sum + item.size, 0);
  if (total < QUIET_BYTES) return write_zip(sources, { method });

  const job = kernel.service<TasksService>("tasks").run<Blob>(
    app_id,
    (context) =>
      createTask<void, Blob>({
        name: `Zip ${name}`,
        execute() {
          let packed = 0;
          return write_zip(sources, {
            method,
            signal: context.signal,
            pace: context.pace,
            on_bytes: (bytes) => {
              packed += bytes;
              this.setProgress(packed / total);
              context.message(`${format_bytes(packed)} of ${format_bytes(total)}`);
            },
          });
        },
      })(),
    {
      title: `Zipping ${name}`,
      done: () => null,
      failed: (error, cancelled) => ({
        title: cancelled ? "Download cancelled" : "Couldn't zip the files",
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
