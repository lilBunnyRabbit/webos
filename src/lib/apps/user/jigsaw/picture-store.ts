import type { FilesService } from "$lib/core/api";
import { get_directory_handle } from "$lib/core/api/services/files/opfs";
import { split_path } from "$lib/core/api/services/files/path";
import { app_data_path } from "$lib/core/contexts/app";

const FOLDER = app_data_path("jigsaw", "picture");

/** The app's own copy of a picture that had no lasting path: from the device, pasted or dropped. */
export function is_kept_picture(path: string): boolean {
  return path.startsWith(`${FOLDER}/`);
}

/** Copies the picture in, into a folder of its own so it keeps its name beside the copy it replaces. */
export async function keep_picture(files: FilesService, picture: Blob, name: string): Promise<string> {
  const id = crypto.randomUUID().slice(0, 8);
  let folder = await files.get_root();
  for (const segment of [...split_path(FOLDER), id]) folder = await get_directory_handle(folder, segment, { create: true });
  const file = await files.create_file(folder, name || "picture", { content: picture });
  return `${FOLDER}/${id}/${file.name}`;
}

/** One saved puzzle, one copy: once `current` is the saved one, the copies of earlier puzzles go. */
export async function drop_other_pictures(files: FilesService, current: string): Promise<void> {
  const folder = await files.get_directory(FOLDER);
  if (!folder) return;
  for (const item of await files.list(folder)) {
    if (!current.startsWith(`${FOLDER}/${item.name}/`)) await files.delete_entry(folder, item.name, { recursive: true });
  }
}
