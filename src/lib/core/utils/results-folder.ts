import kernel, { type FilesService } from "$lib/core/api";
import { is_temporary_path, PATHS } from "$lib/core/api/services/files/hierarchy";
import { join_path, parent_path, split_path } from "$lib/core/api/services/files/path";

export type ResultsFallback = "Documents" | "Music" | "Pictures" | "Videos";

/**
 * Where a tool saves a result: beside its source, or in `~/{fallback}` (created when missing) when the source has no
 * folder to keep it in. That's a dropped or pasted file (`null`) and anything under /tmp, where files picked from the
 * device are copied and which every boot empties (ADR-104). A source whose folder is gone counts as having none.
 */
export async function results_folder(source: string | null | undefined, fallback: ResultsFallback): Promise<string> {
  const files = kernel.service<FilesService>("files");
  if (source && !is_temporary_path(source) && (await files.get_directory(parent_path(source)))) return parent_path(source);
  const path = join_path([...split_path(PATHS.home), fallback]);
  if (await files.get_directory(path)) return path;
  const home = await files.get_directory(PATHS.home);
  if (!home) throw new Error("The home folder is missing.");
  await files.create_directory(home, fallback);
  return path;
}
