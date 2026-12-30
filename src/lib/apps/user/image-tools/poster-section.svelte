<script lang="ts">
  import ToolArt from "./tool-art.svelte";
  import kernel, { type FilesService } from "$lib/core/api";
  import { DownloadButton, OpenButton } from "$lib/core/components/device";
  import { EmptyState, Segmented, Slider, Spinner, StatusBar, Switch, Toolbar } from "$lib/core/components/ui";
  import { get_app_context } from "$lib/core/contexts/app";
  import { paste_files } from "$kit/utils/paste";
  import { available_name } from "$lib/core/api/services/files/opfs";
  import { join_path, parent_path, split_path } from "$lib/core/api/services/files/path";
  import { error_message } from "$lib/core/utils";
  import type { DownloadFile } from "$lib/core/utils/download";
  import { results_folder } from "$lib/core/utils/results-folder";
  import { report_error } from "$kit/utils/report-error";
  import { has_files, image_files, load_image, load_image_at, paint, type SourceImage } from "$kit/utils/image";
  import { Warning as WarningIcon } from "phosphor-svelte";
  import { onDestroy, untrack } from "svelte";
  import { poster_name } from "./naming";
  import {
    LOW_DPI,
    MAX_ACROSS,
    MAX_OVERLAP,
    MAX_SHEETS,
    POOR_DPI,
    format_mm,
    overlap_bands,
    poster_layout,
    sheet_cells,
    type Box,
    type PosterPaper,
  } from "./poster";
  import { write_poster } from "./poster-pdf";
  import type { SectionProps } from "./sections";
  import { empty_storage, storage_schema } from "./storage";

  const PREVIEW_SIDE = 1600;
  /** Past this many columns the labels would cover the picture. */
  const LABELLED_COLUMNS = 12;
  const PAPERS: { value: PosterPaper; label: string }[] = [
    { value: "a4", label: "A4" },
    { value: "letter", label: "Letter" },
    { value: "a3", label: "A3" },
  ];
  const ORIENTATIONS = [
    { value: "portrait", label: "Portrait" },
    { value: "landscape", label: "Landscape" },
  ] as const;
  const MARGINS = [
    { value: "5", label: "5" },
    { value: "10", label: "10" },
    { value: "15", label: "15" },
  ] as const;

  const { picker, initial_paths, active }: SectionProps = $props();
  const { app_id, window: win, storage } = get_app_context();
  const files = $derived(kernel.service<FilesService>("files"));

  const data = storage.file("storage.json", empty_storage(), storage_schema);

  let root = $state<HTMLElement>();
  let source = $state.raw<SourceImage | null>(null);
  let preview = $state.raw<ImageBitmap | null>(null);
  let loading = $state(false);
  let error = $state<string | null>(null);
  let dragging = $state(false);
  let busy = $state(false);

  const layout = $derived(
    source
      ? poster_layout(source.bitmap.width, source.bitmap.height, {
          paper: data.value.poster.paper,
          landscape: data.value.poster.orientation === "landscape",
          across: data.value.poster.across,
          overlap: data.value.poster.overlap,
          margin: Number(data.value.poster.margin),
        })
      : null
  );
  const cells = $derived(layout ? sheet_cells(layout) : []);
  const bands = $derived(layout ? overlap_bands(layout) : []);
  const too_many = $derived(!!layout && layout.sheets.length > MAX_SHEETS);
  const dpi_note = $derived(
    !layout || layout.dpi >= LOW_DPI
      ? null
      : layout.dpi < POOR_DPI
        ? "Very low resolution: sheets will look blocky. Use fewer sheets across or a bigger image."
        : "Low resolution: sheets look soft up close. Fine for a poster seen from a few steps away."
  );

  // A running job keeps cutting sheets from its bitmap after another image is opened; it closes when the job ends.
  let saving: ImageBitmap | null = null;
  let destroyed = false;
  let request = 0;

  function release(image: SourceImage | null, small: ImageBitmap | null) {
    if (image && image.bitmap !== saving) image.bitmap.close();
    small?.close();
  }

  async function shrink(bitmap: ImageBitmap): Promise<ImageBitmap> {
    const scale = Math.min(1, PREVIEW_SIDE / Math.max(bitmap.width, bitmap.height));
    return createImageBitmap(bitmap, {
      resizeWidth: Math.max(1, Math.round(bitmap.width * scale)),
      resizeHeight: Math.max(1, Math.round(bitmap.height * scale)),
      resizeQuality: "high",
    });
  }

  async function load(task: () => Promise<SourceImage>) {
    const id = ++request;
    loading = true;
    error = null;
    try {
      const result = await task();
      const small = await shrink(result.bitmap);
      if (destroyed || id !== request) return release(result, small);
      release(source, preview);
      source = result;
      preview = small;
    } catch (reason) {
      if (id === request) error = error_message(reason);
    } finally {
      if (id === request) loading = false;
    }
  }

  onDestroy(() => {
    destroyed = true;
    release(source, preview);
  });

  const initial = untrack(() => initial_paths[0]);
  if (initial) load(() => load_image_at(initial));

  const start_path = $derived(source?.path ? parent_path(source.path) : undefined);
  const open = (paths: string[]) => load(() => load_image_at(paths[0]));

  function take(list: File[]) {
    const [file] = list;
    if (file) load(() => load_image(file));
  }

  function on_dragover(event: DragEvent) {
    if (!has_files(event)) return;
    event.preventDefault();
    dragging = true;
  }

  function on_dragleave(event: DragEvent) {
    if (!root?.contains(event.relatedTarget as Node | null)) dragging = false;
  }

  function on_drop(event: DragEvent) {
    if (!has_files(event)) return;
    event.preventDefault();
    dragging = false;
    take(image_files(event.dataTransfer));
  }

  async function make(target: string | null): Promise<Blob | null> {
    if (!source || !layout || busy || too_many) return null;
    const image = source;
    busy = true;
    saving = image.bitmap;
    try {
      return await write_poster({
        app_id,
        bitmap: image.bitmap,
        name: image.name,
        paper: data.value.poster.paper,
        layout,
        marks: data.value.poster.marks,
        map: data.value.poster.map,
        target,
      });
    } finally {
      busy = false;
      saving = null;
      if (destroyed || image !== source) image.bitmap.close();
    }
  }

  async function result_file(): Promise<DownloadFile | null> {
    if (!source) return null;
    const name = poster_name(source.name);
    const blob = await make(null);
    return blob && { name, blob };
  }

  async function save() {
    if (!source) return;
    const image = source;
    try {
      const folder = await results_folder(image.path, "Documents");
      const directory = await files.get_directory(folder);
      if (!directory) throw new Error(`${folder}: no such folder`);
      if (image !== source) return;
      await make(join_path([...split_path(folder), await available_name(directory, poster_name(image.name))]));
    } catch (reason) {
      report_error(app_id, "Couldn't save the poster", reason);
    }
  }

  async function save_as() {
    if (!source) return;
    const image = source;
    const path = await win.pick_save({ name: poster_name(image.name), accept: [".pdf", "application/pdf"], start_path, title: "Save poster as" });
    if (path && image === source) await make(path);
  }

  function place(box: Box, grid: { width: number; height: number }) {
    return {
      left: `${(box.x / grid.width) * 100}%`,
      top: `${(box.y / grid.height) * 100}%`,
      width: `${(box.width / grid.width) * 100}%`,
      height: `${(box.height / grid.height) * 100}%`,
    };
  }
</script>

{#snippet heading(text: string)}
  <h3 class="px-0.5 text-2xs font-medium tracking-wide text-foreground/65 uppercase">{text}</h3>
{/snippet}

{#snippet field(label: string)}
  <span class="w-20 shrink-0 text-ui">{label}</span>
{/snippet}

<div
  bind:this={root}
  {@attach active && paste_files({ win, accept: ["image/*"], onfiles: (files) => take(files) })}
  class="relative grid h-full grid-rows-[auto_minmax(0,1fr)_auto]"
  role="region"
  aria-label="Poster print"
  ondragenter={on_dragover}
  ondragover={on_dragover}
  ondragleave={on_dragleave}
  ondrop={on_drop}
>
  <Toolbar>
    {@render picker()}
    <OpenButton icon_only size="sm" label="Open an image" accept={["image/*"]} {start_path} onopen={open} />
    <span class="min-w-20 flex-1 truncate px-1 text-ui font-medium" title={source?.path ?? source?.name}>{source?.name ?? ""}</span>
    {#if source && layout && !loading && !error}
      <DownloadButton variant="primary" size="sm" label="Download PDF" disabled={too_many} {busy} results={result_file} onsave={save} onsave_as={save_as} />
    {/if}
  </Toolbar>

  {#if loading && !source}
    <div class="grid h-full place-items-center"><Spinner label="Loading image" /></div>
  {:else if error && !source}
    <EmptyState icon={WarningIcon} tone="error" title="Couldn't open the image" description={error}>
      {#snippet actions()}<OpenButton label="Open another image" accept={["image/*"]} {start_path} onopen={open} />{/snippet}
    </EmptyState>
  {:else if !source || !preview || !layout}
    <EmptyState
      title="Print one image across many sheets"
      description="Makes a PDF that spreads your image over several pages, with overlap, crop marks and a map for taping it together."
      steps={["Open an image", "Pick the paper and sheets across", "Download the PDF and print it"]}
      hint="Or drop an image anywhere here, or paste one."
    >
      {#snippet illustration()}<ToolArt tool="poster" />{/snippet}
      {#snippet actions()}<OpenButton variant="primary" label="Open an image" accept={["image/*"]} {start_path} onopen={open} />{/snippet}
    </EmptyState>
  {:else}
    {@const grid = layout.grid}
    <div class="grid min-h-0 grid-rows-[minmax(0,1fr)_auto] @2xl:grid-cols-[17rem_minmax(0,1fr)] @2xl:grid-rows-[minmax(0,1fr)]">
      <aside
        class="order-2 flex max-h-64 flex-col gap-4 overflow-auto border-t border-foreground/8 bg-background-light p-3 @2xl:order-none @2xl:max-h-none @2xl:border-t-0 @2xl:border-r"
      >
        <div class="flex flex-col gap-2">
          {@render heading("Paper")}
          <Segmented label="Paper" options={PAPERS} bind:value={data.value.poster.paper} class="w-full *:flex-1" />
          <Segmented label="Orientation" options={[...ORIENTATIONS]} bind:value={data.value.poster.orientation} class="w-full *:flex-1" />
        </div>

        <div class="flex flex-col gap-2">
          {@render heading("Size")}
          <label class="flex items-center gap-2">
            {@render field("Across")}
            <Slider size="sm" min={1} max={MAX_ACROSS} bind:value={data.value.poster.across} class="min-w-0 flex-1" aria-label="Sheets across" />
            <span class="w-12 text-right font-mono text-2xs text-foreground/80 tabular-nums">{layout.columns} × {layout.rows}</span>
          </label>
          <label class="flex items-center gap-2" title="How much each sheet shares with its neighbour, to glue over">
            {@render field("Overlap")}
            <Slider size="sm" min={0} max={MAX_OVERLAP} bind:value={data.value.poster.overlap} class="min-w-0 flex-1" aria-label="Overlap" />
            <span class="w-12 text-right font-mono text-2xs text-foreground/80 tabular-nums">{Math.round(layout.overlap)} mm</span>
          </label>
          <div class="flex items-center gap-2" title="Unprinted border, where crop marks and the sheet's label go">
            {@render field("Margin")}
            <Segmented size="sm" label="Margin" options={[...MARGINS]} bind:value={data.value.poster.margin} class="min-w-0 flex-1 *:flex-1 *:justify-center" />
            <span class="w-12 text-right font-mono text-2xs text-foreground/80">mm</span>
          </div>
        </div>

        <div class="flex flex-col gap-2">
          {@render heading("Print")}
          <label class="flex items-center justify-between gap-2 text-ui">
            Crop marks
            <Switch bind:checked={data.value.poster.marks} />
          </label>
          <label class="flex items-center justify-between gap-2 text-ui" title="A first page showing where every sheet goes">
            Assembly map
            <Switch bind:checked={data.value.poster.map} />
          </label>
        </div>

        <div class="flex flex-col gap-1">
          {@render heading("Result")}
          <p class="px-0.5 text-ui">
            {layout.sheets.length} sheets{data.value.poster.map ? " and a map" : ""}
            <span class="block font-mono text-2xs text-foreground/65 tabular-nums">{format_mm(layout.poster.width)} × {format_mm(layout.poster.height)}</span>
            <span class={["block font-mono text-2xs tabular-nums", dpi_note ? "text-warning" : "text-foreground/65"]}>{Math.round(layout.dpi)} DPI</span>
          </p>
          {#if too_many}
            <p class="px-0.5 text-2xs text-warning">More than {MAX_SHEETS} sheets. Use fewer across or bigger paper.</p>
          {:else if dpi_note}
            <p class="px-0.5 text-2xs text-warning">{dpi_note}</p>
          {/if}
        </div>
      </aside>

      <div class="stage grid min-h-0 grid-rows-[minmax(0,1fr)] p-3 @xl:p-6">
        <div class="grid min-h-0 place-items-center [container-type:size]">
          <div
            class="paper relative overflow-hidden rounded-xs ring-1 ring-foreground/10"
            style:aspect-ratio="{grid.width} / {grid.height}"
            style:width="min(100cqw, calc(100cqh * {grid.width / grid.height}))"
          >
            <canvas
              {@attach paint(preview)}
              class="absolute top-0 left-0 block"
              style:width="{(layout.poster.width / grid.width) * 100}%"
              style:height="{(layout.poster.height / grid.height) * 100}%"
              aria-label="{layout.columns} by {layout.rows} sheets"
            ></canvas>
            {#each bands as band, index (index)}
              {@const at = place(band, grid)}
              <div class="band pointer-events-none absolute" style:left={at.left} style:top={at.top} style:width={at.width} style:height={at.height}></div>
            {/each}
            {#each cells as cell (cell.label)}
              {@const at = place(cell, grid)}
              <div class="cell pointer-events-none absolute grid place-items-center" style:left={at.left} style:top={at.top} style:width={at.width} style:height={at.height}>
                {#if layout.columns <= LABELLED_COLUMNS}
                  <span class="rounded-sm bg-background-light/85 px-1 font-mono text-2xs font-medium text-foreground tabular-nums">{cell.label}</span>
                {/if}
              </div>
            {/each}
          </div>
        </div>
      </div>
    </div>

    <StatusBar>
      <span>{source.bitmap.width} × {source.bitmap.height} px</span>
      <span>{layout.columns} × {layout.rows} sheets</span>
      <span class={dpi_note ? "text-warning" : undefined}>{Math.round(layout.dpi)} DPI</span>
      {#if busy}<span class="ml-auto flex items-center gap-1.5 text-foreground"><Spinner label="Making the PDF" /> Making the PDF</span>{/if}
    </StatusBar>
  {/if}

  {#if dragging}
    <div class="pointer-events-none absolute inset-2 grid place-items-center rounded-xl bg-primary/10 ring-1 ring-primary/60 animate-pop-in">
      <span class="rounded-lg bg-background-light px-3 py-1.5 text-ui font-medium shadow-raised">Drop to open</span>
    </div>
  {/if}
</div>

<style>
  .stage {
    background: var(--background-darker);
  }

  .paper {
    background: color-mix(in oklch, var(--foreground) 10%, transparent);
  }

  .band {
    background: color-mix(in oklch, var(--primary) 30%, transparent);
  }

  .cell {
    outline: 1px solid var(--primary);
  }
</style>
