import { createTask, createTaskGroup, ExecutionMode } from "@lilbunnyrabbit/task-manager";
import kernel, { TaskJobStatus, type TaskReport, type TasksService } from "$lib/core/api";
import type { AppId } from "$lib/core/api/services/apps/type";
import { format_bytes } from "$lib/core/utils";
import { download_files, type DownloadFile } from "$lib/core/utils/download";

export type JobReport = TaskReport & { title: string };

/** One unit of a job: a page, a file or a part. Its string result goes to the task's log. */
export interface JobUnit {
  name: string;
  status?: string;
  run(): Promise<string | void>;
}

/** The report of a job that made its files for a download. A job retried from its toast hands them over from there too. */
export function download_report(app_id: AppId, title: string, files: DownloadFile[], zip_name = "download.zip"): JobReport {
  const size = format_bytes(files.reduce((sum, file) => sum + file.blob.size, 0));
  return {
    title,
    message: `${files.length === 1 ? files[0].name : `${files.length} files`} · ${size}`,
    actions: [{ label: "Download again", on_click: () => void download_files(files, zip_name, { app_id }) }],
  };
}

/**
 * A sequential group with one task per unit. `build` runs again on Retry, so state the units share (a document being
 * written) belongs inside it.
 */
export async function run_job(
  app_id: AppId,
  title: string,
  build: () => JobUnit[],
  report: () => JobReport,
  signal?: AbortSignal
): Promise<boolean> {
  let done = 0;
  let total = 0;
  const job = kernel.service<TasksService>("tasks").run<void>(
    app_id,
    (context) => {
      const units = build();
      done = 0;
      total = units.length;
      return createTaskGroup({
        name: title,
        mode: ExecutionMode.SEQUENTIAL,
        tasks: () =>
          units.map((unit) =>
            createTask<void, void>({
              name: unit.name,
              parse: unit.status ? () => ({ status: unit.status }) : undefined,
              async execute() {
                context.signal.throwIfAborted();
                const line = await unit.run();
                if (line) this.logger.info(line);
                this.setProgress(1);
                done++;
                context.message(`${done} of ${total}`);
                await context.pace();
              },
            })()
          ),
      })();
    },
    {
      title,
      signal,
      done: report,
      failed: (_, cancelled) => (cancelled ? { title: "Stopped", message: `${done} of ${total} done` } : {}),
    }
  );
  await job.done;
  return job.status === TaskJobStatus.DONE;
}
