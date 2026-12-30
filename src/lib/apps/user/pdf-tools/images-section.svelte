<script lang="ts">
  import ToolArt from "./tool-art.svelte";
  import kernel, { type AppsService } from "$lib/core/api";
  import { DropZone, source_at, type SourceFile } from "$kit/components/drop-zone";
  import { DownloadButton, OpenButton } from "$lib/core/components/device";
  import { EmptyState, IconButton, Select, StatusBar, Toolbar } from "$lib/core/components/ui";
  import { get_app_context } from "$lib/core/contexts/app";
  import { cn } from "$lib/core/utils";
  import {
    ArrowLeft as ArrowLeftIcon,
    ArrowRight as ArrowRightIcon,
    DotsSixVertical as DotsSixVerticalIcon,
    ImageSquare as ImageSquareIcon,
    Trash as TrashIcon,
    X as XIcon,
  } from "phosphor-svelte";
  import { untrack, type Snippet } from "svelte";
  import { empty_storage, storage_schema } from "./storage";
  import { PageSize } from "./geometry";
  import { download_report, run_job, type JobReport } from "./job";
  import { images_pdf_name } from "./naming";
  import { PdfWriter } from "./pdf";
  import { IMAGE_ACCEPT, PDF_ACCEPT, is_image, pdf_file, prepare_image, write_at } from "./pdf-files";
  import { ReorderHandler } from "./reorder.handler.svelte";
  import { parent_path } from "$lib/core/api/services/files/path";
  import type { DownloadFile } from "$lib/core/utils/download";

  const { picker, initial_paths, active }: { picker: Snippet; initial_paths: string[]; active: boolean } = $props();
  const { app_id, window: win, storage } = get_app_context();
  const apps = $derived(kernel.service<AppsService>("apps"));

  interface ImageItem {
    id: string;
    source: SourceFile;
    url: string;
  }

  const SIZES = [
    { value: PageSize.A4, label: "A4" },
    { value: PageSize.LETTER, label: "Letter" },
    { value: PageSize.A3, label: "A3" },
    { value: PageSize.IMAGE, label: "Image size" },
  ];
  const MARGINS = [
    { value: "0", label: "No margin" },
    { value: "18", label: "Small margin" },
    { value: "36", label: "Margin" },
    { value: "72", label: "Wide margin" },
  ];

  const data = storage.file("storage.json", empty_storage(), storage_schema);

  let items = $state.raw<ImageItem[]>([]);
  let busy = $state(false);
  const start_path = $derived.by(() => {
    const path = items.find((item) => item.source.path)?.source.path;
    return path ? parent_path(path) : undefined;
  });

  const reorder = new ReorderHandler("x", (from, slot) => move_to(from, slot > from ? slot - 1 : slot));

  function move_to(from: number, to: number) {
    if (from === to || to < 0 || to >= items.length) return;
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    items = next;
  }

  function add(sources: SourceFile[]) {
    const added = sources.filter(is_image).map((source) => ({ id: crypto.randomUUID(), source, url: URL.createObjectURL(source.file) }));
    items = [...items, ...added];
  }

  function remove(id: string) {
    const item = items.find((entry) => entry.id === id);
    if (item) URL.revokeObjectURL(item.url);
    items = items.filter((entry) => entry.id !== id);
  }

  function clear() {
    for (const item of items) URL.revokeObjectURL(item.url);
    items = [];
  }

  $effect(() => () => untrack(() => items).forEach((item) => URL.revokeObjectURL(item.url)));

  async function add_paths(paths: string[]) {
    const sources = await Promise.all(paths.map((path) => source_at(path).catch(() => null)));
    add(sources.filter((source) => source !== null));
  }

  const initial = untrack(() => initial_paths);
  if (initial.length) void add_paths(initial);

  const name = $derived(images_pdf_name(items.map((item) => item.source.name)));

  async function create(write: (bytes: Uint8Array) => void | Promise<void>, report: () => JobReport): Promise<boolean> {
    if (!items.length || busy) return false;
    const list = items.map((item) => item.source);
    const { size, margin } = data.value.images;
    busy = true;
    const ok = await run_job(
      app_id,
      `Making a PDF of ${list.length} ${list.length === 1 ? "image" : "images"}`,
      () => {
        const writer = new PdfWriter();
        return [
          ...list.map((source) => ({
            name: source.name,
            async run() {
              const image = await prepare_image(source);
              await writer.append_image(image, size, Number(margin));
              return `${image.width}×${image.height} ${image.kind.toUpperCase()}`;
            },
          })),
          { name: "Write PDF", run: async () => write(await writer.finish()) },
        ];
      },
      report
    );
    busy = false;
    return ok;
  }

  async function result_file(): Promise<DownloadFile[] | null> {
    const files: DownloadFile[] = [];
    const target = name;
    const ok = await create(
      (bytes) => void (files[0] = pdf_file(target, bytes)),
      () => download_report(app_id, "PDF created", files)
    );
    return ok ? files : null;
  }

  async function save_as() {
    const count = items.length;
    const path = await win.pick_save({ name, accept: PDF_ACCEPT, start_path: start_path ?? "/home", title: "Save PDF as" });
    if (!path) return;
    await create(
      (bytes) => write_at(path, bytes),
      () => ({ title: "PDF created", message: `${path} · ${count} ${count === 1 ? "page" : "pages"}`, actions: [{ label: "Open", on_click: () => apps.open(path) }] })
    );
  }

  function on_key(event: KeyboardEvent, index: number) {
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      remove(items[index].id);
      return;
    }
    if (!event.altKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    event.preventDefault();
    const to = index + (event.key === "ArrowLeft" ? -1 : 1);
    move_to(index, to);
    queueMicrotask(() => document.querySelector<HTMLElement>(`[data-image-id="${items[to]?.id}"]`)?.focus());
  }
</script>

<DropZone label="Drop images to add them" accept={IMAGE_ACCEPT} multiple {active} class="grid h-full grid-rows-[auto_1fr_auto]" ondrop={add}>
  <Toolbar>
    {@render picker()}
    <OpenButton icon_only size="sm" icon={ImageSquareIcon} label="Add images" accept={IMAGE_ACCEPT} multiple {start_path} disabled={busy} onopen={add_paths} />
    <span class="flex-1"></span>
    <Select size="sm" aria-label="Page size" class="w-auto" options={SIZES} bind:value={data.value.images.size} />
    <Select size="sm" aria-label="Margin" class="w-auto" options={MARGINS} bind:value={data.value.images.margin} />
    {#if items.length}
      <IconButton label="Remove all" size="sm" onclick={clear} disabled={busy}><TrashIcon weight="bold" /></IconButton>
    {/if}
    <DownloadButton variant="primary" size="sm" class="ml-auto" disabled={!items.length} {busy} results={result_file} onsave_as={save_as} />
  </Toolbar>

  <div class={cn("min-h-0 overflow-auto", items.length && "bg-background-darker")}>
    {#if !items.length}
      <EmptyState
        title="Make a PDF from images"
        description="Each image becomes a page, in the order shown: scans, photos of receipts, screenshots."
        steps={["Add images", "Put them in order", "Download the PDF"]}
        hint="Or drop images anywhere here, or paste them."
      >
        {#snippet illustration()}<ToolArt tool="images" />{/snippet}
        {#snippet actions()}
          <OpenButton variant="primary" icon={ImageSquareIcon} label="Add images" accept={IMAGE_ACCEPT} multiple onopen={add_paths} />
        {/snippet}
      </EmptyState>
    {:else}
      <ol
        {@attach reorder.attachment()}
        role="listbox"
        aria-label="Pages in order. Alt+Left and Alt+Right move the focused image, Delete removes it."
        class="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-3 p-3"
      >
        {#each items as item, index (item.id)}
          <li
            data-image-id={item.id}
            role="option"
            aria-selected="false"
            data-reorder-index={index}
            tabindex="0"
            onkeydown={(event) => on_key(event, index)}
            class={cn(
              "group relative flex cursor-grab flex-col gap-1.5 rounded-lg p-2 outline-none select-none hover:bg-foreground/6 focus-visible:ring-2 focus-visible:ring-cottontail focus-visible:ring-inset",
              reorder.from === index && "opacity-40"
            )}
          >
            {#if reorder.from !== null && reorder.slot === index}
              <span class="absolute inset-y-2 -left-2 w-0.5 rounded-full bg-primary"></span>
            {/if}
            {#if reorder.from !== null && reorder.slot === items.length && index === items.length - 1}
              <span class="absolute inset-y-2 -right-2 w-0.5 rounded-full bg-primary"></span>
            {/if}
            <div class="grid aspect-square place-items-center overflow-hidden">
              <img src={item.url} alt="" draggable="false" class="max-h-full max-w-full shadow-raised" />
            </div>
            <div class="flex items-center gap-1">
              <span class="font-mono text-2xs text-foreground/65 tabular-nums">{index + 1}</span>
              <span class="min-w-0 flex-1 truncate text-2xs" title={item.source.name}>{item.source.name}</span>
              <span data-reorder-grip class="hidden size-9 shrink-0 touch-none place-items-center text-foreground/65 pointer-coarse:grid" aria-hidden="true">
                <DotsSixVerticalIcon weight="bold" class="size-4" />
              </span>
            </div>
            <div class="absolute top-1 right-1 flex gap-0.5 rounded-md bg-background-light opacity-0 shadow-raised group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
              <IconButton label="Move left" size="sm" class="hidden @md:inline-flex" disabled={index === 0} onclick={() => move_to(index, index - 1)}><ArrowLeftIcon weight="bold" /></IconButton>
              <IconButton label="Move right" size="sm" class="hidden @md:inline-flex" disabled={index === items.length - 1} onclick={() => move_to(index, index + 1)}><ArrowRightIcon weight="bold" /></IconButton>
              <IconButton label="Remove {item.source.name}" size="sm" onclick={() => remove(item.id)}><XIcon weight="bold" /></IconButton>
            </div>
          </li>
        {/each}
      </ol>
    {/if}
  </div>

  <StatusBar>
    <span>{items.length} {items.length === 1 ? "image" : "images"}</span>
    <span>{SIZES.find((size) => size.value === data.value.images.size)?.label} · {MARGINS.find((margin) => margin.value === data.value.images.margin)?.label.toLowerCase()}</span>
  </StatusBar>
</DropZone>
