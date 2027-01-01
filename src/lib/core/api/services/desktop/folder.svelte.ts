import type { AppId, AppProps, AppsService, FilesService, OpenOptions } from "$lib/core/api";
import { resolve_replaced } from "../apps/replaces";
import { parse_shortcut, serialize_shortcut, shortcut_label, SHORTCUT_EXTENSION } from "../apps/shortcut";
import {
  clamp_widget_size,
  initial_widget_size,
  parse_widget,
  serialize_widget,
  widget_label,
  WIDGET_EXTENSION,
  type WidgetFile,
} from "../apps/widget";
import { WidgetStyle, type WidgetSize } from "../apps/type";
import { file_extension } from "../apps/associations";
import { PATHS } from "../files/hierarchy";
import { available_name } from "../files/opfs";
import { join_path, split_path } from "../files/path";
import type { FileSystemItem } from "../files/type";
import type { DesktopItem } from "./type";

/** Shortcuts written into an empty desktop on first boot. */
export const DEFAULT_SHORTCUTS: AppId[] = ["getting-started", "settings", "file-explorer", "terminal"];

interface DesktopFolderOptions {
  files: () => FilesService;
  apps: () => AppsService;
  /** Reads the layout file that belongs to the owner. `null` when it doesn't exist yet. */
  read_layout: () => Promise<string | null>;
  /** Called once for an empty folder that has never had a layout: write the default shortcuts and a layout. */
  seed: (folder: DesktopFolder) => Promise<void>;
  /**
   * Hands the layout text to the owner with the first entries, in the same tick. Only once: after that the owner's
   * in-memory layout is the truth, and it may be rewriting the file while the folder is re-read.
   */
  loaded: (layout: string | null) => void;
}

/**
 * The `/home/Desktop` folder as items (ADR-022): reading, watching, seeding and the file operations both the desktop
 * grid and the mobile home share (ADR-016). The owner keeps the layout; this keeps the folder.
 */
export class DesktopFolder {
  public entries = $state.raw<DesktopItem[]>([]);

  private dispose_watch?: () => void;
  private reload_id = 0;
  private layout_loaded = false;
  private widget_writes: Promise<void> = Promise.resolve();

  constructor(private options: DesktopFolderOptions) {}

  async init(): Promise<void> {
    await this.reload();

    this.dispose_watch = $effect.root(() => {
      let first = true;
      $effect(() => {
        this.options.files().revision(PATHS.desktop);
        // The first run only subscribes; init() already loaded the folder.
        if (first) {
          first = false;
          return;
        }
        this.reload().catch((error) => console.error("[DesktopFolder] Failed to reload the desktop", error));
      });
    });
  }

  destroy(): void {
    this.dispose_watch?.();
  }

  public async handle(): Promise<FileSystemDirectoryHandle> {
    const folder = await this.options.files().get_directory(PATHS.desktop);
    if (!folder) throw new Error(`${PATHS.desktop} is missing`);
    return folder;
  }

  public get(name: string): DesktopItem | undefined {
    return this.entries.find((entry) => entry.name === name);
  }

  public names(): string[] {
    return this.entries.map((entry) => entry.name);
  }

  /**
   * Re-reads the folder. A shortcut can be moved or rewritten between listing and reading it (that also bumps the
   * revision), so a read that fails that way is stale and retried rather than reported.
   */
  private async reload(attempt = 0): Promise<void> {
    try {
      await this.read();
    } catch (error) {
      const stale =
        error instanceof DOMException && (error.name === "NotFoundError" || error.name === "NotReadableError");
      if (!stale || attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50 * (attempt + 1)));
      return this.reload(attempt + 1);
    }
  }

  private async read(): Promise<void> {
    const id = ++this.reload_id;
    const files = this.options.files();
    const folder = await this.handle();
    // The layout file is read until it's been handed over once; later reloads would race the owner's own writes to it.
    const [items, layout] = await Promise.all([
      files.list(folder),
      this.layout_loaded ? null : this.options.read_layout(),
    ]);
    const visible = items.filter((item) => !item.name.startsWith("."));

    // An empty folder with no layout file has never been set up: seed it once, then read what was written. The layout
    // file the seed writes stops this from running again.
    if (!this.layout_loaded && layout === null && visible.length === 0) {
      await this.options.seed(this);
      return this.reload();
    }

    const texts = await Promise.all(
      visible.map(async (item) =>
        item.kind === "file" && [WIDGET_EXTENSION, SHORTCUT_EXTENSION].includes(file_extension(item.name))
          ? (await item.handle.getFile()).text()
          : null
      )
    );
    const entries = visible.map((item, index) => this.reuse(this.to_entry(item, texts[index])));

    // A newer reload started while this one was reading; its result wins.
    if (id !== this.reload_id) return;
    this.entries = entries;
    if (!this.layout_loaded) {
      this.layout_loaded = true;
      this.options.loaded(layout);
    }
  }

  private to_entry(item: FileSystemItem, text: string | null): DesktopItem {
    if (item.kind === "directory") return { kind: "directory", name: item.name };

    const widget = file_extension(item.name) === WIDGET_EXTENSION && text !== null ? parse_widget(text) : null;
    if (widget) {
      const { w, h, style = WidgetStyle.CARD } = widget;
      const { id: app, props } = this.current(widget.app, widget.props);
      // Clamped for display only; the file keeps what it says until the user resizes it.
      const size = clamp_widget_size({ w, h }, this.options.apps().get(app)?.widget_size);
      return { kind: "widget", name: item.name, label: widget_label(item.name), app_id: app, props, size, style };
    }

    const shortcut = file_extension(item.name) === SHORTCUT_EXTENSION && text !== null ? parse_shortcut(text) : null;
    const target = shortcut && this.current(shortcut.app_id, shortcut.props);
    return target
      ? { kind: "shortcut", name: item.name, label: shortcut_label(item.name), app_id: target.id, props: target.props }
      : { kind: "file", name: item.name, type: item.type ?? "" };
  }

  /** A shortcut or widget to a replaced app id (ADR-071) shows and opens as the app that took it over; the file stays as is. */
  private current(id: AppId, props: AppProps | undefined): { id: AppId; props: AppProps | undefined } {
    const apps = this.options.apps();
    if (apps.get(id)) return { id, props };
    return resolve_replaced(Array.from(apps.list(), ([, manifest]) => manifest), id, props) ?? { id, props };
  }

  /** The current object when nothing about the entry changed, so icons and widgets keep their props across reloads. */
  private reuse(entry: DesktopItem): DesktopItem {
    const current = this.get(entry.name);
    return current && JSON.stringify(current) === JSON.stringify(entry) ? current : entry;
  }

  /** Writes `{App name}.desktop`, auto-renamed on a clash. Returns the file name, or `null` for an unknown app. */
  public async write_shortcut(app_id: AppId, props?: AppProps): Promise<string | null> {
    const manifest = this.options.apps().get(app_id);
    if (!manifest) return null;

    const folder = await this.handle();
    const name = await available_name(folder, `${manifest.name}${SHORTCUT_EXTENSION}`);
    await this.options.files().create_file(folder, name, { content: serialize_shortcut({ app_id, props }) });
    this.list_now({ kind: "shortcut", name, label: shortcut_label(name), app_id, props });
    return name;
  }

  /** Writes `{label}.widget`, auto-renamed on a clash. Returns the file name, or `null` for an app without a widget. */
  public async write_widget(
    app_id: AppId,
    options: { label: string; props?: AppProps; size?: WidgetSize }
  ): Promise<string | null> {
    const manifest = this.options.apps().get(app_id);
    if (!manifest?.widget) return null;

    const folder = await this.handle();
    const label = options.label.replace(/[/\\:]/g, " ").trim() || "Widget";
    const name = await available_name(folder, `${label}${WIDGET_EXTENSION}`);
    const { w, h } = initial_widget_size(manifest.widget_size, options.size);
    await this.options
      .files()
      .create_file(folder, name, { content: serialize_widget({ app: app_id, props: options.props, w, h }) });
    const size = clamp_widget_size({ w, h }, manifest.widget_size);
    this.list_now({ kind: "widget", name, label: widget_label(name), app_id, props: options.props, size, style: WidgetStyle.CARD });
    return name;
  }

  /**
   * Listed at once, like a resize: a caller checking `items()` right after (pin twice) or placing the new entry on a home
   * screen must see it before the reload lands.
   */
  private list_now(entry: DesktopItem): void {
    this.entries = [...this.entries.filter(({ name }) => name !== entry.name), entry];
  }

  public write_widget_size(name: string, size: WidgetSize): Promise<void> {
    return this.write_widget_fields(name, { size }, { w: size.w, h: size.h });
  }

  public write_widget_style(name: string, style: WidgetStyle): Promise<void> {
    return this.write_widget_fields(name, { style }, { style });
  }

  private write_widget_fields(
    name: string,
    entry_fields: { size?: WidgetSize; style?: WidgetStyle },
    file_fields: Partial<WidgetFile>
  ): Promise<void> {
    // Shown at once: the reload the write triggers lands later, and a second Shift+arrow must build on this size.
    this.entries = this.entries.map((entry) =>
      entry.name === name && entry.kind === "widget" ? { ...entry, ...entry_fields } : entry
    );
    // Queued, so quick changes reach the file in the order they were made.
    this.widget_writes = this.widget_writes
      .catch(() => {})
      .then(async () => {
        const folder = await this.handle();
        const file = await this.options.files().get_file(join_path(split_path(PATHS.desktop), name));
        const widget = file && parse_widget(await file.text());
        if (!widget) return;
        await this.options
          .files()
          .create_file(folder, name, { content: serialize_widget({ ...widget, ...file_fields }), overwrite: true });
      });
    return this.widget_writes;
  }

  public async remove(name: string): Promise<void> {
    const item = this.get(name);
    if (!item) return;
    await this.options.files().delete_entry(await this.handle(), item.name, { recursive: item.kind === "directory" });
  }

  public async rename(name: string, new_name: string): Promise<void> {
    await this.options.files().rename_entry(await this.handle(), name, new_name);
  }

  public async create_folder(name: string): Promise<void> {
    await this.options.files().create_directory(await this.handle(), name);
  }

  public open(item: DesktopItem, options?: OpenOptions): void {
    const path = join_path(split_path(PATHS.desktop), item.name);
    switch (item.kind) {
      case "shortcut":
      case "widget":
      case "file":
        // Shortcuts go through open() too, so a missing target app gets the same "Broken shortcut" toast as in Explorer.
        this.options
          .apps()
          .open(path, options)
          .catch((error) => console.error(`[DesktopFolder] Failed to open ${item.name}`, error));
        return;
      case "directory":
        this.options.apps().launch("file-explorer", { path });
    }
  }
}

/** Writes a file into a `/var/lib` subfolder, creating the subfolder on first use. */
export async function write_var_lib(
  files: FilesService,
  directory: string,
  file: string,
  content: string | Blob
): Promise<void> {
  let handle = await files.get_directory(`${PATHS.var_lib}/${directory}`);
  if (!handle) {
    const var_lib = await files.get_directory(PATHS.var_lib);
    if (!var_lib) throw new Error(`${PATHS.var_lib} is missing`);
    handle = await files.create_directory(var_lib, directory);
  }
  await files.create_file(handle, file, { content, overwrite: true });
}
