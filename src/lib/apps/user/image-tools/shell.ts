import kernel, { TaskJobStatus, type AppsService, type FilesService } from "$lib/core/api";
import { available_name } from "$lib/core/api/services/files/opfs";
import { base_name, parent_path, resolve_path } from "$lib/core/api/services/files/path";
import { assert_writable, file_value, is_file_value, type FileValue } from "$lib/core/api/services/files/shell";
import { ArgKind } from "$lib/core/api/services/shell/arg";
import { error_message, parse_bytes } from "$lib/core/utils";
import {
  ShellError,
  type CommandContext,
  type Completion,
  type ShellService,
  type ShellSession,
  type Tagged,
} from "$lib/core/api/services/shell/type";
import {
  ImageFormat,
  is_image_file,
  load_image,
  read_pixels,
  write_image,
  type SourceImage,
} from "$kit/utils/image";
import { compare_images } from "./compare";
import { concat_images, type Align, type Direction } from "./join";
import {
  is_image_name,
  joined_name,
  kept_format,
  poster_name,
  split_folder_name,
  tile_name,
  transparent_name,
  trimmed_name,
  fitted_name,
} from "./naming";
import { MAX_SHEETS, parse_length, poster_layout, type PosterPaper } from "./poster";
import { write_poster } from "./poster-pdf";
import { remove_colours } from "./remove-background";
import { Section } from "./sections";
import { compute_layout, render_tiles, SplitDirection } from "./split";
import { crop, find_crop_bounds } from "./trim";
import {
  DEFAULT_OUTPUT,
  DEFAULT_SPEC,
  extension_of,
  parse_dimensions,
  plan_output,
  test_image_name,
  TEST_FORMATS,
  type Pattern,
  type TestFormat,
  type TestImageSpec,
} from "./test-image";
import { results_folder } from "$lib/core/utils/results-folder";
import { generate_test_image } from "./test-image-job";
import { images_in, squash_images, type SquashSource } from "./squash-job";
import { SQUASH_FORMAT_NAMES, type SquashFormatName } from "./squash";
import { FIT_QUALITY, format_limit, parse_limit, type FitFormat } from "./fit";
import { run_fit } from "./fit-job";
import { convert_all as convert_every, zip_cards } from "./convert-job";
import { converted_name, formats_folder_name, formats_zip_name } from "./convert";
import { ENCODER_INFO } from "$kit/utils/codecs/formats";

const APP_ID = "image-tools";
const POSTER_MARGIN = 10;

const files = () => kernel.service<FilesService>("files");

const child_path = (folder: string, name: string) => `${folder === "/" ? "" : folder}/${name}`;

async function decode(path: string): Promise<SourceImage> {
  const file = await files().get_file(path);
  if (!file) throw new ShellError(`${path}: no such file`);
  try {
    return await load_image(file, path);
  } catch {
    throw new ShellError(`${path}: not an image this browser can read`);
  }
}

async function input_paths(given: string[], context: CommandContext<unknown>): Promise<string[]> {
  if (given.length > 0 || !context.piped) return given;
  const paths: string[] = [];
  for await (const value of context.input) {
    if (is_file_value(value)) paths.push(value.path);
    else if (typeof value === "string") paths.push(value);
  }
  return paths;
}

async function folder_at(path: string): Promise<FileSystemDirectoryHandle> {
  const directory = await files().get_directory(path);
  if (!directory) throw new ShellError(`${path}: no such folder`);
  return directory;
}

async function written(path: string): Promise<FileValue> {
  const file = await files().get_file(path);
  return file_value(path, "file", file?.size ?? null, file?.lastModified ?? null);
}

async function write_beside(
  source: string,
  name: string,
  canvas: OffscreenCanvas,
  format: ImageFormat,
  elevated: boolean
): Promise<FileValue> {
  const folder = parent_path(source);
  const target = child_path(folder, await available_name(await folder_at(folder), name));
  assert_writable(target, elevated);
  await write_image(target, canvas, { format });
  return written(target);
}

async function assert_image(path: string): Promise<void> {
  const file = await files().get_file(path);
  if (!file) throw new ShellError(`${path}: no such file`);
  if (!is_image_file(file)) throw new ShellError(`${path}: not an image`);
}

export async function tools({ args, session }: CommandContext<{ section?: Section; path?: string }>): Promise<void> {
  const path = args.path === undefined ? undefined : resolve_path(session.cwd, args.path);
  if (path !== undefined) await assert_image(path);
  kernel.service<AppsService>("apps").launch(APP_ID, { section: args.section, path });
}

export function open_compare(before: string, after: string): void {
  kernel.service<AppsService>("apps").launch(APP_ID, { section: Section.COMPARE, paths: [before, after] });
}

export async function imgdiff({
  args,
  session,
}: CommandContext<{ before: string; after: string; tolerance: number; open: boolean }>): Promise<Tagged | void> {
  const before = resolve_path(session.cwd, args.before);
  const after = resolve_path(session.cwd, args.after);
  if (args.open) {
    await assert_image(before);
    await assert_image(after);
    return open_compare(before, after);
  }
  const images: SourceImage[] = [];
  try {
    images.push(await decode(before), await decode(after));
    const stats = compare_images(read_pixels(images[0].bitmap), read_pixels(images[1].bitmap), args.tolerance);
    const { scale, dx, dy } = stats.alignment;
    return {
      $type: "image-diff",
      changed: stats.changed,
      regions: stats.regions,
      dx,
      dy,
      scale,
      match: Math.round(stats.match * 100) / 100,
      before,
      after,
    };
  } finally {
    for (const image of images) image.bitmap.close();
  }
}

export async function trim(context: CommandContext<{ paths: string[]; alpha: number }>): Promise<FileValue[]> {
  const { args, session, elevated } = context;
  const typed = await input_paths(args.paths, context);
  if (typed.length === 0) throw new ShellError("trim needs at least one image");
  const out: FileValue[] = [];
  for (const path of typed.map((item) => resolve_path(session.cwd, item))) {
    const image = await decode(path);
    try {
      const cropped = crop(image.bitmap, find_crop_bounds(read_pixels(image.bitmap), args.alpha));
      const { format, extension } = kept_format(image.name, false);
      out.push(await write_beside(path, trimmed_name(image.name, extension), cropped, format, elevated));
    } finally {
      image.bitmap.close();
    }
  }
  return out;
}

export async function split({
  args,
  session,
  elevated,
}: CommandContext<{ path: string; cols?: number; rows?: number }>): Promise<FileValue[]> {
  if ((args.cols === undefined) === (args.rows === undefined))
    throw new ShellError("give --cols or --rows: tiles are square, so the other side follows");
  const path = resolve_path(session.cwd, args.path);
  const image = await decode(path);
  try {
    const layout = compute_layout(image.bitmap.width, image.bitmap.height, {
      direction: args.cols === undefined ? SplitDirection.ROWS : SplitDirection.COLUMNS,
      count: args.cols ?? args.rows ?? 1,
    });
    const folder = parent_path(path);
    assert_writable(child_path(folder, split_folder_name(image.name)), elevated);
    const target = await files().create_directory(await folder_at(folder), split_folder_name(image.name));
    const target_path = child_path(folder, target.name);
    const out: string[] = [];
    for await (const tile of render_tiles(image.bitmap, layout)) {
      const handle = await files().create_file(target, tile_name(image.name, tile.number), { content: tile.blob });
      out.push(child_path(target_path, handle.name));
    }
    return Promise.all(out.map(written));
  } finally {
    image.bitmap.close();
  }
}

export async function join(
  context: CommandContext<{
    paths: string[];
    direction: Direction;
    gap: number;
    align: Align;
    fit: boolean;
    background: string;
    opacity: number;
  }>
): Promise<FileValue> {
  const { args, session, elevated } = context;
  const typed = await input_paths(args.paths, context);
  if (typed.length < 2) throw new ShellError("join needs at least two images");
  const paths = typed.map((item) => resolve_path(session.cwd, item));
  const images: SourceImage[] = [];
  try {
    for (const path of paths) images.push(await decode(path));
    const canvas = concat_images(
      images.map((image) => image.bitmap),
      {
        gap: args.gap,
        align: args.align,
        background: args.background,
        alpha: args.opacity,
        fit: args.fit,
        direction: args.direction,
      }
    );
    if (!canvas) throw new ShellError("nothing to join");
    return await write_beside(paths[0], joined_name(".png"), canvas, ImageFormat.PNG, elevated);
  } finally {
    for (const image of images) image.bitmap.close();
  }
}

export async function unbg({
  args,
  session,
  elevated,
}: CommandContext<{ path: string; color: string[] }>): Promise<FileValue> {
  const path = resolve_path(session.cwd, args.path);
  const image = await decode(path);
  try {
    const { format, extension } = kept_format(image.name, true);
    const result = remove_colours(image.bitmap, args.color);
    return await write_beside(path, transparent_name(image.name, extension), result, format, elevated);
  } finally {
    image.bitmap.close();
  }
}

export interface PosterArgs {
  path: string;
  across: number;
  paper: PosterPaper;
  overlap: string;
  landscape: boolean;
  out?: string;
}

async function poster_target(source: string, out: string | undefined, cwd: string, elevated: boolean): Promise<string> {
  const name = poster_name(base_name(source));
  let path: string;
  if (out === undefined) path = child_path(parent_path(source), await available_name(await folder_at(parent_path(source)), name));
  else {
    const typed = resolve_path(cwd, out);
    if (await files().get_directory(typed)) path = child_path(typed, await available_name(await folder_at(typed), name));
    else {
      await folder_at(parent_path(typed));
      path = /\.pdf$/i.test(typed) ? typed : `${typed}.pdf`;
    }
  }
  assert_writable(path, elevated);
  return path;
}

export async function poster({ args, session, signal, elevated }: CommandContext<PosterArgs>): Promise<FileValue> {
  const overlap = parse_length(args.overlap);
  if (overlap === null) throw new ShellError(`${args.overlap}: give the overlap like 10mm, 1cm or 0.5in`);
  const path = resolve_path(session.cwd, args.path);
  const image = await decode(path);
  try {
    const layout = poster_layout(image.bitmap.width, image.bitmap.height, {
      paper: args.paper,
      landscape: args.landscape,
      across: args.across,
      overlap,
      margin: POSTER_MARGIN,
    });
    if (layout.sheets.length > MAX_SHEETS)
      throw new ShellError(`${layout.sheets.length} sheets is too many; use fewer across or bigger paper`);
    const target = await poster_target(path, args.out, session.cwd, elevated);
    const done = await write_poster({
      app_id: APP_ID,
      bitmap: image.bitmap,
      name: image.name,
      paper: args.paper,
      layout,
      marks: true,
      map: true,
      target,
      signal,
    });
    if (!done) throw new ShellError(signal.aborted ? "stopped" : "couldn't write the poster");
    return written(target);
  } finally {
    image.bitmap.close();
  }
}

function format_from_name(path: string): TestFormat | null {
  const extension = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  if (extension === "jpg") return "jpeg";
  return TEST_FORMATS.find((format) => format === extension) ?? null;
}

export interface TestImgArgs {
  dimensions?: string;
  pattern: Pattern;
  pixel: number;
  format?: TestFormat;
  quality: number;
  size?: string;
  to?: string;
  label?: string;
  grid: boolean;
  plain: boolean;
}

export async function testimg({ args, session, signal, elevated }: CommandContext<TestImgArgs>): Promise<FileValue> {
  const dimensions = args.dimensions === undefined ? DEFAULT_SPEC : parse_dimensions(args.dimensions);
  if (!dimensions) throw new ShellError(`${args.dimensions}: give the size as WxH, like 1920x1080`);
  const target = args.size === undefined ? null : parse_bytes(args.size);
  if (target === null && args.size !== undefined) throw new ShellError(`${args.size}: give a size like 500MB or 2GB`);
  const typed = args.to === undefined ? null : resolve_path(session.cwd, args.to);
  const into = typed !== null && (await files().get_directory(typed)) ? typed : null;
  const format = args.format ?? (typed && !into ? format_from_name(typed) : null) ?? DEFAULT_OUTPUT.format;

  const spec: TestImageSpec = {
    ...DEFAULT_SPEC,
    width: dimensions.width,
    height: dimensions.height,
    pattern: args.pattern,
    cell: args.pixel,
    grid: args.grid,
    label: args.label ?? DEFAULT_SPEC.label,
    ...(args.plain ? { border: 0, rulers: 0, grid: false, crosshair: false, corners: false, label: "" } : {}),
  };
  const output = { format, quality: args.quality, target };
  const plan = plan_output(spec, output);
  if (!plan.ok) throw new ShellError(plan.error);

  let path: string;
  if (typed === null || into !== null) {
    const folder = into ?? (await results_folder(null, "Pictures"));
    path = child_path(folder, await available_name(await folder_at(folder), test_image_name(spec, plan.width, plan.height, format)));
  } else {
    await folder_at(parent_path(typed));
    path = format_from_name(typed) ? typed : `${typed}.${extension_of(format)}`;
  }
  assert_writable(path, elevated);

  const result = await generate_test_image(APP_ID, spec, output, path, signal).catch((error: unknown) => {
    throw new ShellError(error_message(error));
  });
  if (!result.ok) throw new ShellError(result.error);
  return written(path);
}

export async function complete_images(partial: string, context: { session: ShellSession }): Promise<Completion[]> {
  const completer = kernel.service<ShellService>("shell").completer(ArgKind.PATH);
  if (!completer) return [];
  return (await completer(partial, context)).filter((item) => item.final === false || is_image_name(item.value));
}

export interface SquashArgs {
  paths: string[];
  format: SquashFormatName;
  quality: number;
  max?: number;
  to?: string;
  under?: string;
  floor: number;
}

export async function squash(context: CommandContext<SquashArgs>): Promise<FileValue[]> {
  const { args, session, signal, elevated } = context;
  const typed = await input_paths(args.paths, context);
  if (typed.length === 0) throw new ShellError("squash needs at least one image or folder");
  const paths: string[] = [];
  for (const path of typed.map((item) => resolve_path(session.cwd, item))) {
    if (await files().get_directory(path)) paths.push(...(await images_in(path)));
    else paths.push(path);
  }
  if (paths.length === 0) throw new ShellError("no images to squash");

  const sources: SquashSource[] = [];
  for (const path of paths) {
    const file = await files().get_file(path);
    if (!file) throw new ShellError(`${path}: no such file`);
    if (!is_image_file(file)) throw new ShellError(`${path}: not an image`);
    sources.push({ name: file.name, path, file });
  }
  const under = args.under === undefined ? null : parse_limit(args.under);
  if (args.under !== undefined && under === null) throw new ShellError(`${args.under}: give the size like 500KB or 2MB`);
  const folder = args.to === undefined ? null : resolve_path(session.cwd, args.to);
  if (folder !== null) await folder_at(folder);
  for (const target of new Set(folder === null ? paths.map(parent_path) : [folder]))
    assert_writable(child_path(target, "x"), elevated);

  const outcome = await squash_images({
    app_id: APP_ID,
    sources,
    options: { format: SQUASH_FORMAT_NAMES[args.format], quality: args.quality, max: args.max ?? null },
    under: under === null ? null : { limit: under, floor: args.floor },
    folder,
    signal,
  });
  if (outcome.status !== TaskJobStatus.DONE)
    throw new ShellError(outcome.status === TaskJobStatus.CANCELLED ? "stopped" : (outcome.error ?? "failed"));
  return Promise.all(outcome.results.flatMap((result) => (result?.path ? [written(result.path)] : [])));
}

export interface FitArgs {
  path: string;
  size: string;
  format: FitFormat;
  max?: number;
}

export async function fit({ args, session, signal, elevated }: CommandContext<FitArgs>): Promise<FileValue> {
  const limit = parse_limit(args.size);
  if (limit === null) throw new ShellError(`${args.size}: give the size like 500KB or 2MB`);
  const path = resolve_path(session.cwd, args.path);
  const file = await files().get_file(path);
  if (!file) throw new ShellError(`${path}: no such file`);
  if (!is_image_file(file) && !/\.jxl$/i.test(file.name)) throw new ShellError(`${path}: not an image`);
  const folder = parent_path(path);
  assert_writable(child_path(folder, "x"), elevated);
  const result = await run_fit(
    APP_ID,
    { name: file.name, path, file },
    { limit, format: args.format, max: args.max ?? null, ...FIT_QUALITY },
    { signal }
  );
  if (!result) throw new ShellError(signal.aborted ? "stopped" : "couldn't fit the image");
  if (!result.fitted)
    throw new ShellError(`couldn't get under ${format_limit(limit)}: the smallest try was ${format_limit(result.blob.size)}`);
  const handle = await files().create_file(await folder_at(folder), fitted_name(file.name, ENCODER_INFO[result.target].extension), {
    content: result.blob,
  });
  return written(child_path(folder, handle.name));
}

export async function convert_all({
  args,
  session,
  signal,
  elevated,
}: CommandContext<{ path: string; zip: boolean }>): Promise<FileValue[]> {
  const path = resolve_path(session.cwd, args.path);
  const file = await files().get_file(path);
  if (!file) throw new ShellError(`${path}: no such file`);
  if (!is_image_file(file) && !/\.jxl$/i.test(file.name)) throw new ShellError(`${path}: not an image`);
  const folder = parent_path(path);
  assert_writable(child_path(folder, "x"), elevated);
  const outcome = await convert_every(APP_ID, { name: file.name, path, file }, { signal });
  if (outcome.status !== TaskJobStatus.DONE)
    throw new ShellError(outcome.status === TaskJobStatus.CANCELLED ? "stopped" : (outcome.error ?? "failed"));
  const cards = outcome.cards.filter((card) => card.blob);
  if (!cards.length) throw new ShellError("no format could be written");
  const directory = await folder_at(folder);
  if (args.zip) {
    const handle = await files().create_file(directory, formats_zip_name(file.name), { content: await zip_cards(file.name, cards) });
    return [await written(child_path(folder, handle.name))];
  }
  const target = await files().create_directory(directory, formats_folder_name(file.name));
  const target_path = child_path(folder, target.name);
  const out: FileValue[] = [];
  for (const card of cards) {
    const handle = await files().create_file(target, converted_name(file.name, card.format), { content: card.blob! });
    out.push(await written(child_path(target_path, handle.name)));
  }
  return out;
}
