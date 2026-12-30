import { createTask, createTaskGroup } from "@lilbunnyrabbit/task-manager";
import kernel, { TaskJobStatus, type AppsService, type FilesService, type TasksService } from "$lib/core/api";
import type { AppId } from "$lib/core/api/services/apps/type";
import { PATHS } from "$lib/core/api/services/files/hierarchy";
import { base_name, parent_path } from "$lib/core/api/services/files/path";
import { error_message, format_bytes } from "$lib/core/utils";
import { download_blob } from "$lib/core/utils/download";
import { download_name, explain_fetch_error, status_line, type Prepared } from "./request";

const files = () => kernel.service<FilesService>("files");

export interface DownloadTarget {
  folder: string;
  name?: string;
}

export type DownloadResult = { ok: true; path: string; size: number } | { ok: false; error: string; cancelled: boolean };

interface Part {
  handle: FileSystemFileHandle;
  name: string;
  size: number;
}

const child_path = (folder: string, name: string) => `${folder === "/" ? "" : folder}/${name}`;

export async function downloads_folder(): Promise<string> {
  if (await files().get_directory(PATHS.downloads)) return PATHS.downloads;
  const home = await files().get_directory(parent_path(PATHS.downloads));
  if (!home) throw new Error("The home folder is missing.");
  await files().create_directory(home, base_name(PATHS.downloads));
  return PATHS.downloads;
}

function problem(error: unknown, url: string): string {
  if (!(error instanceof TypeError)) return error_message(error);
  const { title, detail } = explain_fetch_error(error, url, { online: navigator.onLine, protocol: location.protocol });
  return `${title}. ${detail}`;
}

interface Body {
  response: Response;
  name: string;
  /** `null` when the server doesn't say, or says it for the compressed bytes. */
  total: number | null;
}

async function open_body(request: Prepared, signal: AbortSignal, given_name?: string): Promise<Body> {
  signal.throwIfAborted();
  const response = await fetch(request.url, { ...request.init, signal }).catch((error: unknown) => {
    throw new Error(problem(error, request.url));
  });
  if (!response.ok) throw new Error(`The server answered ${status_line(response.status, response.statusText)}`);
  const name = given_name ?? download_name(response.url || request.url, response.headers.get("content-disposition"), response.headers.get("content-type"));
  const length = Number(response.headers.get("content-length"));
  const total = Number.isFinite(length) && length > 0 && !response.headers.get("content-encoding") ? length : null;
  return { response, name, total };
}

interface BodySteps {
  write: (chunk: Uint8Array<ArrayBuffer>) => void | Promise<void>;
  progress: (value: number) => void;
  message: (text: string) => void;
}

async function read_body({ response, total }: Body, { write, progress, message }: BodySteps): Promise<number> {
  let received = 0;
  const reader = response.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    await write(value);
    received += value.byteLength;
    if (total !== null) progress(Math.min(received / total, 0.99));
    message(total === null ? format_bytes(received) : `${format_bytes(received)} of ${format_bytes(total)}`);
  }
  return received;
}

const received_line = ({ response, total }: Body) => `${status_line(response.status, response.statusText)} · ${total === null ? "size unknown" : format_bytes(total)}`;

const failed = (error: unknown, cancelled: boolean) => ({
  title: cancelled ? "Download cancelled" : "Download failed",
  message: cancelled ? "Nothing was saved" : error_message(error),
});

const PIECE_BYTES = 8 * 1024 * 1024;

/**
 * Sends the response to the browser's downloads. The body is collected in blobs, never in a file of ours: it can be
 * private, and nothing tells a page when the browser has finished reading a file it would have to delete. The browser
 * keeps a big blob on disk and drops it with the last reference, a cancel or a closed tab. A blob per few megabytes
 * hands the bytes over as they come, so the page never holds the whole body.
 */
export async function download_to_device(app_id: AppId, request: Prepared): Promise<void> {
  const label = download_name(request.url, null, null);
  let summary = "";
  const job = kernel.service<TasksService>("tasks").run(
    app_id,
    (context) => {
      const fetch_body = createTask<void, void>({
        name: "Download",
        parse() {
          if (this.status === "in-progress") return { status: request.url };
        },
        async execute() {
          const body = await open_body(request, context.signal);
          this.logger.info(received_line(body));
          const pieces: Blob[] = [];
          let chunks: Uint8Array<ArrayBuffer>[] = [];
          let held = 0;
          const pack = () => {
            pieces.push(new Blob(chunks));
            chunks = [];
            held = 0;
          };
          const size = await read_body(body, {
            write: (chunk) => {
              chunks.push(chunk);
              held += chunk.byteLength;
              if (held >= PIECE_BYTES) pack();
            },
            progress: (value) => this.setProgress(value),
            message: context.message,
          });
          pack();
          const blob = new Blob(pieces, { type: body.response.headers.get("content-type") ?? "" });
          // A blob the browser had no room for only fails when read, which would be a broken download reported as done.
          await blob.slice(-1).arrayBuffer().catch(() => {
            throw new Error(`The browser has no room for ${format_bytes(size)}. The arrow beside Download saves it to WebOS files instead.`);
          });
          context.signal.throwIfAborted();
          context.message(null);
          // Sent from inside the task, so Retry after a failure downloads too.
          download_blob(blob, body.name);
          summary = `${body.name} · ${format_bytes(size)}`;
          this.logger.info(summary);
        },
      });
      return createTaskGroup({ name: `Download ${label}`, tasks: () => [fetch_body()] })();
    },
    { title: `Downloading ${label}`, done: () => ({ title: "Downloaded", message: summary }), failed }
  );
  await job.done;
}

// The body streams into a part file in /tmp and moves into place once complete, so a cancelled or failed run leaves
// nothing in the target folder and the folder never shows a half-written file.
export async function download(app_id: AppId, request: Prepared, target: DownloadTarget, signal?: AbortSignal): Promise<DownloadResult> {
  if (signal?.aborted) return { ok: false, error: "stopped", cancelled: true };
  const label = target.name ?? download_name(request.url, null, null);
  let path = "";
  let size = 0;

  const job = kernel.service<TasksService>("tasks").run(
    app_id,
    (context) => {
      let part: Part | null = null;
      const fetch_body = createTask<void, void>({
        name: "Download",
        parse() {
          if (this.status === "in-progress") return { status: request.url };
        },
        async execute() {
          const body = await open_body(request, context.signal, target.name);
          this.logger.info(received_line(body));

          const tmp = await files().get_directory(PATHS.tmp);
          if (!tmp) throw new Error("The /tmp folder is missing.");
          const handle = await files().create_file(tmp, `api-client-${crypto.randomUUID()}.part`);
          const writable = await handle.createWritable();
          try {
            const received = await read_body(body, {
              write: (chunk) => writable.write(chunk),
              progress: (value) => this.setProgress(value),
              message: context.message,
            });
            await writable.close();
            part = { handle, name: body.name, size: received };
          } catch (error) {
            await writable.abort().catch(() => {});
            await files().delete_entry(tmp, handle.name).catch(() => {});
            throw error;
          }
        },
      });

      const save = createTask<void, void>({
        name: "Save",
        async execute() {
          const { handle, name, size: bytes } = part!;
          const tmp = await files().get_directory(PATHS.tmp);
          const folder = await files().get_directory(target.folder);
          if (!folder) {
            await files().delete_entry(tmp, handle.name).catch(() => {});
            throw new Error(`${target.folder}: no such folder`);
          }
          const moved = await files().move_file(tmp, handle, folder, name);
          path = child_path(target.folder, moved.name);
          size = bytes;
          context.message(null);
          this.logger.info(`${path} · ${format_bytes(size)}`);
        },
      });

      return createTaskGroup({ name: `Download ${label}`, tasks: () => [fetch_body(), save()] })();
    },
    {
      title: `Downloading ${label}`,
      signal,
      done: () => ({
        title: "Downloaded",
        message: `${path} · ${format_bytes(size)}`,
        actions: [{ label: "Open", on_click: () => void kernel.service<AppsService>("apps").open(path) }],
      }),
      failed,
    }
  );
  await job.done;
  if (job.status === TaskJobStatus.DONE) return { ok: true, path, size };
  const cancelled = job.status === TaskJobStatus.CANCELLED;
  return { ok: false, error: cancelled ? "stopped" : (job.error ?? "failed"), cancelled };
}
