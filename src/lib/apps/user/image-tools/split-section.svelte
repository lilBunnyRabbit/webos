<script lang="ts">
  import ToolArt from "./tool-art.svelte";
  import kernel, { NotificationType, type AppsService, type FilesService, type NotificationsService } from "$lib/core/api";
  import { get_app_context } from "$lib/core/contexts/app";
  import { paste_files } from "$kit/utils/paste";
  import { DownloadButton, OpenButton } from "$lib/core/components/device";
  import { EmptyState, Input, Segmented, Separator, Spinner, StatusBar, Toolbar } from "$lib/core/components/ui";
  import { cn, error_message } from "$lib/core/utils";
  import type { DownloadFile } from "$lib/core/utils/download";
  import {
    Columns as ColumnsIcon,
    Rows as RowsIcon,
    WarningCircle as WarningCircleIcon,
  } from "phosphor-svelte";
  import { onDestroy, untrack } from "svelte";
  import type { SectionProps } from "./sections";
  import { clamp_count, compute_layout, draw_preview, MAX_COUNT, render_tiles, SplitDirection } from "./split";
  import { split_folder_name, tile_name } from "./naming";
  import { has_files, image_files, load_image, type SourceImage } from "$kit/utils/image";
  import { parent_path } from "$lib/core/api/services/files/path";

  const { picker, initial_paths, active }: SectionProps = $props();

  const { app_id, window: win } = get_app_context();
  const files = $derived(kernel.service<FilesService>("files"));
  const notifications = $derived(kernel.service<NotificationsService>("notifications"));

  let source = $state.raw<SourceImage | null>(null);
  let loading = $state(false);
  let load_error = $state<{ title: string; description: string } | null>(null);
  let load_id = 0;

  let direction = $state<SplitDirection>(SplitDirection.COLUMNS);
  let count = $state(1);
  let progress = $state<{ done: number; total: number } | null>(null);
  let dragging = $state(false);

  const layout = $derived(
    source ? compute_layout(source.bitmap.width, source.bitmap.height, { direction, count }) : null
  );

  function report(title: string, error: unknown, type: NotificationType = NotificationType.ERROR) {
    console.error(`[ImageTools] ${title}`, error);
    notifications.notify(app_id, { type, title, message: error_message(error) });
  }

  // A save keeps rendering tiles from its bitmap after another image is opened; that one closes when the save ends.
  let saving: ImageBitmap | null = null;
  let destroyed = false;

  function release(bitmap: ImageBitmap) {
    if (bitmap !== saving) bitmap.close();
  }

  onDestroy(() => {
    destroyed = true;
    if (source) release(source.bitmap);
  });

  async function open_file(file: File, file_path: string | null) {
    const id = ++load_id;
    loading = true;
    try {
      const loaded = await load_image(file, file_path);
      if (id !== load_id) return loaded.bitmap.close();
      const previous = source;
      source = loaded;
      if (previous) release(previous.bitmap);
      load_error = null;
    } catch (error) {
      if (id !== load_id) return;
      if (source) report("Couldn't open the image", error);
      else load_error = { title: "Couldn't open the image", description: error_message(error) };
    } finally {
      if (id === load_id) loading = false;
    }
  }

  async function open_path(file_path: string) {
    const id = ++load_id;
    try {
      const file = await files.get_file(file_path);
      if (id !== load_id) return;
      if (file) return open_file(file, file_path);
      if (source) report("File not found", file_path);
      else load_error = { title: "File not found", description: file_path };
    } catch (error) {
      if (id !== load_id) return;
      if (source) report("Couldn't read the file", error);
      else load_error = { title: "Couldn't read the file", description: error_message(error) };
    }
  }

  const start_path = $derived(source?.path ? parent_path(source.path) : undefined);
  const open = (paths: string[]) => open_path(paths[0]);

  const initial = untrack(() => initial_paths[0]);
  if (initial) open_path(initial);

  /** Every tile in turn, with progress; the bitmap stays open to the end even when another image is opened. */
  async function cut_tiles(bitmap: ImageBitmap, plan: NonNullable<typeof layout>, take: (tile: { number: number; blob: Blob }) => void | Promise<void>) {
    const total = plan.columns * plan.rows;
    progress = { done: 0, total };
    saving = bitmap;
    try {
      for await (const tile of render_tiles(bitmap, plan)) {
        await take(tile);
        progress = { done: tile.number, total };
      }
    } finally {
      progress = null;
      saving = null;
      if (destroyed || bitmap !== source?.bitmap) bitmap.close();
    }
  }

  async function result_files(): Promise<DownloadFile[] | null> {
    if (!source || !layout || progress) return null;
    const { bitmap, name } = source;
    const tiles: DownloadFile[] = [];
    await cut_tiles(bitmap, layout, (tile) => void tiles.push({ name: tile_name(name, tile.number), blob: tile.blob }));
    return tiles;
  }

  async function save() {
    if (!source || !layout || progress) return;
    const { bitmap, name } = source;
    const plan = layout;

    const folder = await win.pick_directory({ title: "Save tiles to…", start_path });
    if (!folder || bitmap !== source?.bitmap) return;

    const total = plan.columns * plan.rows;
    try {
      const parent = await files.get_directory(folder);
      if (!parent) throw new Error(`${folder} no longer exists`);
      // Made with the first tile: an await before cut_tiles would let another image close this bitmap.
      let target: FileSystemDirectoryHandle | null = null;
      let target_path = "";
      await cut_tiles(bitmap, plan, async (tile) => {
        target ??= await files.create_directory(parent, split_folder_name(name));
        target_path = `${folder === "/" ? "" : folder}/${target.name}`;
        await files.create_file(target, tile_name(name, tile.number), { content: tile.blob });
      });
      notifications.notify(app_id, {
        title: `Saved ${total} ${total === 1 ? "tile" : "tiles"}`,
        message: target_path,
        actions: [{ label: "Show folder", on_click: () => kernel.service<AppsService>("apps").launch("file-explorer", { path: target_path }) }],
      });
    } catch (error) {
      report("Couldn't save the tiles", error);
    }
  }

  function on_drag(event: DragEvent) {
    if (!has_files(event)) return;
    event.preventDefault();
    if (event.type === "dragleave") {
      if (!(event.currentTarget as Node).contains(event.relatedTarget as Node | null)) dragging = false;
    } else {
      dragging = true;
    }
  }

  function on_drop(event: DragEvent) {
    if (!has_files(event)) return;
    event.preventDefault();
    dragging = false;
    const file = image_files(event.dataTransfer)[0];
    if (file) open_file(file, null);
    else report("Not an image", "Drop a PNG, JPEG, WebP or other image file", NotificationType.WARNING);
  }
</script>

<div
  role="presentation"
  class={cn("relative grid h-full grid-rows-[auto_minmax(0,1fr)_auto] outline-none", dragging && "ring-2 ring-primary ring-inset")}
  ondragenter={on_drag}
  ondragover={on_drag}
  ondragleave={on_drag}
  ondrop={on_drop}
  {@attach active && paste_files({ win, accept: ["image/*"], onfiles: (files) => open_file(files[0], null) })}
>
  <Toolbar>
    {@render picker()}
    <OpenButton icon_only size="sm" label="Open an image" accept={["image/*"]} {start_path} onopen={open} />
    {#if source}
      <span class="hidden min-w-0 flex-1 truncate px-1 text-ui font-medium @md:block" title={source.path ?? source.name}>{source.name}</span>
      <span class="flex-1 @md:hidden"></span>
      <Segmented
        size="sm"
        label="Split into"
        bind:value={direction}
        options={[
          { value: SplitDirection.COLUMNS, label: "Columns", icon: ColumnsIcon },
          { value: SplitDirection.ROWS, label: "Rows", icon: RowsIcon },
        ]}
      />
      <Input
        size="sm"
        type="number"
        class="w-16"
        aria-label={direction === SplitDirection.COLUMNS ? "Columns" : "Rows"}
        min="1"
        max={MAX_COUNT}
        value={count}
        oninput={(event) => {
          const value = event.currentTarget.valueAsNumber;
          if (Number.isFinite(value)) count = clamp_count(value);
        }}
      />
      <Separator vertical />
      <DownloadButton variant="primary" size="sm" busy={!!progress} results={result_files} zip_name="{split_folder_name(source.name)}.zip" onsave_as={save} />
    {/if}
  </Toolbar>

  {#if !source}
    {#if loading}
      <div class="grid h-full place-items-center"><Spinner label="Loading image" /></div>
    {:else if load_error}
      <EmptyState icon={WarningCircleIcon} tone="error" title={load_error.title} description={load_error.description}>
        {#snippet actions()}<OpenButton label="Open another image" accept={["image/*"]} {start_path} onopen={open} />{/snippet}
      </EmptyState>
    {:else}
      <EmptyState
        title="Cut an image into tiles"
        description="Cuts one image into equal squares for a grid layout."
        steps={["Open an image", "Pick how many tiles", "Download them as a zip"]}
        hint="Or drop an image anywhere here, or paste one."
      >
        {#snippet illustration()}<ToolArt tool="split" />{/snippet}
        {#snippet actions()}<OpenButton variant="primary" label="Open an image" accept={["image/*"]} {start_path} onopen={open} />{/snippet}
      </EmptyState>
    {/if}
  {:else}
    <div class="stage grid min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center p-6">
      {#if layout}
        <canvas
          class="max-h-full max-w-full rounded-sm"
          aria-label="{layout.columns} by {layout.rows} tiles"
          {@attach (canvas) => draw_preview(canvas, source!.bitmap, layout)}
        ></canvas>
      {/if}
    </div>

    <StatusBar>
      {#if progress}
        <span class="flex items-center gap-1.5 text-foreground"><Spinner label="Cutting" /> Tile {progress.done} of {progress.total}</span>
      {/if}
      {#if layout}
        <span>{layout.columns} × {layout.rows} tiles</span>
        <span>{layout.tile} px</span>
      {/if}
      <span class="ml-auto hidden @sm:block">{source.bitmap.width} × {source.bitmap.height}</span>
    </StatusBar>
  {/if}
</div>

<style>
  .stage {
    background: var(--background-darker);
  }
</style>
