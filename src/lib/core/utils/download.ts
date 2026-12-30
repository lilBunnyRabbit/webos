import type { AppId } from "$lib/core/api/services/apps/type";

export interface DownloadFile {
  name: string;
  blob: Blob;
}

export interface DownloadOptions {
  /** Whose task and toast a big zip is; File Explorer's by default. */
  app_id?: AppId;
  signal?: AbortSignal;
}

export function download_blob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Revoked later: some browsers start reading the URL only after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Hands results to the browser's downloads (ADR-104): one file as it is, several as one zip called `zip_name`, since a
 * browser asks before a page downloads many files. Resolves `false` when there was nothing to send or it was cancelled.
 */
export async function download_files(files: DownloadFile[], zip_name: string, options: DownloadOptions = {}): Promise<boolean> {
  if (files.length === 0) return false;
  if (files.length === 1) {
    // A file saved over or deleted since it was opened can't be read, and the browser would drop the download silently.
    await files[0].blob
      .slice(0, 1)
      .arrayBuffer()
      .catch(() => {
        throw new Error(`${files[0].name} changed or was deleted after it was opened. Open it again.`);
      });
    download_blob(files[0].blob, files[0].name);
    return true;
  }
  const [{ download_zip }, { device_item }, { add_item }] = await Promise.all([
    import("./zip/operations"),
    import("./zip/files"),
    import("./zip/create"),
  ]);
  const items = files.reduce<Parameters<typeof add_item>[0]>((all, { name, blob }) => add_item(all, device_item(new File([blob], name))), []);
  return download_zip(items, zip_name, options);
}
