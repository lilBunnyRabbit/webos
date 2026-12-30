import type { FilesService } from "$lib/core/api";
import { base_name, parent_path, split_path } from "$lib/core/api/services/files/path";
import { app_data_path } from "$lib/core/contexts/app";

export const APP_ID = "soundboard";
export const SOUNDS_DIR = app_data_path(APP_ID, "sounds");
/** Pad pictures that had no lasting path of their own; one picked from WebOS files stays where it is. */
export const IMAGES_DIR = app_data_path(APP_ID, "images");

async function ensure_directory(files: FilesService, path: string): Promise<FileSystemDirectoryHandle> {
  let directory = await files.get_root();
  for (const segment of split_path(path)) {
    directory = (await files.exists(directory, segment, "directory"))
      ? await directory.getDirectoryHandle(segment)
      : await files.create_directory(directory, segment);
  }
  return directory;
}

export async function import_sound(files: FilesService, file: File): Promise<string> {
  const handle = await files.create_file(await ensure_directory(files, SOUNDS_DIR), file.name || "sound", { content: file });
  return handle.name;
}

export function read_sound(files: FilesService, name: string): Promise<File | null> {
  return files.get_file(`${SOUNDS_DIR}/${name}`);
}

export async function delete_sound(files: FilesService, name: string): Promise<void> {
  await delete_file(files, SOUNDS_DIR, name);
}

export async function import_image(files: FilesService, file: File): Promise<string> {
  const handle = await files.create_file(await ensure_directory(files, IMAGES_DIR), file.name || "picture", { content: file });
  return `${IMAGES_DIR}/${handle.name}`;
}

/** Deletes the app's own copy; a picture elsewhere in WebOS is the user's and stays. */
export async function delete_image(files: FilesService, path: string): Promise<void> {
  if (parent_path(path) === IMAGES_DIR) await delete_file(files, IMAGES_DIR, base_name(path));
}

async function delete_file(files: FilesService, folder: string, name: string): Promise<void> {
  const directory = await files.get_directory(folder);
  if (!directory || !(await files.exists(directory, name, "file"))) return;
  await files.delete_entry(directory, name);
}
