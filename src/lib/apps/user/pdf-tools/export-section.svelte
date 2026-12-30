<script lang="ts">
  import kernel, { type AppsService } from "$lib/core/api";
  import { DropZone } from "$kit/components/drop-zone";
  import { DownloadButton, OpenButton } from "$lib/core/components/device";
  import { Input, Section as Group, Segmented, Select, SettingRow, StatusBar, Switch, Toolbar } from "$lib/core/components/ui";
  import { get_app_context } from "$lib/core/contexts/app";
  import { untrack, type Snippet } from "svelte";
  import { empty_storage, storage_schema } from "./storage";
  import { download_report, run_job, type JobReport } from "./job";
  import { page_image_name, pages_zip_name } from "./naming";
  import { PDF_ACCEPT, write_into } from "./pdf-files";
  import PdfPlaceholder from "./pdf-placeholder.svelte";
  import { PdfSlot } from "./pdf-slot.svelte";
  import PdfThumb from "./pdf-thumb.svelte";
  import { flatten_groups, parse_ranges } from "./ranges";
  import { canvas_blob, page_info, render_page } from "./render";
  import { ThumbCache } from "./thumbs.svelte";
  import { parent_path } from "$lib/core/api/services/files/path";
  import { format_bytes } from "$lib/core/utils";
  import type { DownloadFile } from "$lib/core/utils/download";

  const { picker, initial_paths, active }: { picker: Snippet; initial_paths: string[]; active: boolean } = $props();
  const { app_id, window: win, storage } = get_app_context();
  const apps = $derived(kernel.service<AppsService>("apps"));

  const FORMATS = [
    { value: "png", label: "PNG" },
    { value: "jpg", label: "JPEG" },
  ] as const;
  const SCALES = [
    { value: "1", label: "1× · 72 dpi" },
    { value: "2", label: "2× · 144 dpi" },
    { value: "3", label: "3× · 216 dpi" },
    { value: "4", label: "4× · 288 dpi" },
  ];

  const data = storage.file("storage.json", empty_storage(), storage_schema);
  let all_pages = $state(true);
  let ranges = $state("1");
  let busy = $state(false);
  let first_size = $state<{ width: number; height: number } | null>(null);

  const slot = new PdfSlot();
  const loaded = $derived(slot.loaded);
  let cache = $state.raw<ThumbCache | null>(null);

  $effect(() => () => slot.close());
  $effect(() => {
    const current = loaded;
    if (!current) return;
    const next = new ThumbCache(current.document, 360, () => !win.is_visible);
    untrack(() => (cache = next));
    void page_info(current.document, 0).then((info) => (first_size = info));
    return () => next.destroy();
  });
  $effect(() => {
    if (win.is_visible) void cache?.pump();
  });

  const first = untrack(() => initial_paths[0]);
  if (first) void slot.open(first);

  const pages = $derived.by((): { list: number[]; error: string | null } => {
    if (!loaded) return { list: [], error: null };
    if (all_pages) return { list: Array.from({ length: loaded.count }, (_, index) => index + 1), error: null };
    const parsed = parse_ranges(ranges, loaded.count);
    return parsed.ok ? { list: flatten_groups(parsed.groups), error: null } : { list: [], error: parsed.error };
  });

  const pixel_size = $derived(
    first_size ? `${Math.round(first_size.width * Number(data.value.export.scale))} × ${Math.round(first_size.height * Number(data.value.export.scale))} px` : ""
  );

  const start_path = $derived(loaded?.source.path ? parent_path(loaded.source.path) : undefined);
  const open = (paths: string[]) => void slot.open(paths[0]);

  async function export_pages(write: (index: number, name: string, blob: Blob) => void | Promise<void>, report: (count: number) => JobReport): Promise<boolean> {
    if (!loaded || !pages.list.length || busy) return false;
    const { document, source, count } = loaded;
    const list = pages.list;
    const { format, scale } = data.value.export;
    const type = format === "png" ? "image/png" : "image/jpeg";
    busy = true;
    const ok = await run_job(
      app_id,
      `Exporting ${list.length} ${list.length === 1 ? "page" : "pages"}`,
      () =>
        list.map((page, index) => ({
          name: `Page ${page}`,
          async run() {
            const canvas = await render_page(document, page - 1, Number(scale));
            const blob = await canvas_blob(canvas, type, 0.92);
            canvas.width = canvas.height = 0;
            await write(index, page_image_name(source.name, page, count, format), blob);
            return format_bytes(blob.size);
          },
        })),
      () => report(list.length)
    );
    busy = false;
    return ok;
  }

  const zip_name = $derived(pages_zip_name(loaded?.source.name ?? ""));

  async function result_files(): Promise<DownloadFile[] | null> {
    const files: DownloadFile[] = [];
    const zip = zip_name;
    const ok = await export_pages(
      (index, name, blob) => void (files[index] = { name, blob }),
      () => download_report(app_id, "Pages exported", files, zip)
    );
    return ok ? files : null;
  }

  async function save_as() {
    const folder = await win.pick_directory({ title: "Save the images into", start_path: start_path ?? "/home" });
    if (!folder) return;
    await export_pages(
      async (_, name, blob) => void (await write_into(folder, name, blob)),
      (count) => ({ title: "Pages exported", message: `${count} ${count === 1 ? "image" : "images"} in ${folder}`, actions: [{ label: "Show", on_click: () => apps.open(folder) }] })
    );
  }
</script>

<DropZone label="Drop a PDF to export its pages" accept={PDF_ACCEPT} {active} class="grid h-full grid-rows-[auto_1fr_auto]" ondrop={(sources) => void slot.open(sources[0])}>
  <Toolbar>
    {@render picker()}
    <OpenButton icon_only size="sm" label="Open a PDF" accept={PDF_ACCEPT} {start_path} onopen={open} />
    <span class="min-w-0 flex-1 truncate px-1 text-ui font-medium">{loaded?.source.name ?? ""}</span>
    {#if loaded}
      <DownloadButton variant="primary" size="sm" class="ml-auto" disabled={!pages.list.length} {busy} results={result_files} {zip_name} onsave_as={save_as} />
    {/if}
  </Toolbar>

  <div class="min-h-0 overflow-auto">
    {#if !loaded}
      <PdfPlaceholder
        {slot}
        tool="export"
        title="Turn pages into images"
        description="Saves pages as PNG or JPEG images, at the resolution you pick."
        steps={["Open a PDF", "Pick the pages and resolution", "Download the images"]}
        onopen={open}
      />
    {:else}
      <div class="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-5 @md:px-6 @xl:flex-row @xl:items-start">
        <div class="mx-auto w-40 shrink-0 @xl:mx-0">
          <PdfThumb {cache} index={0} class="rounded-lg bg-background-darker p-2" />
          <p class="mt-1.5 text-center font-mono text-2xs text-foreground/65">page 1</p>
        </div>
        <div class="flex min-w-0 flex-1 flex-col gap-6">
          <Group title="Images">
            <SettingRow label="Format" description={data.value.export.format === "png" ? "Sharp, larger files." : "Smaller files, slight blur on text."}>
              {#snippet children({ id })}
                <Segmented {id} size="sm" label="Format" options={[...FORMATS]} bind:value={data.value.export.format} />
              {/snippet}
            </SettingRow>
            <SettingRow label="Resolution" description={pixel_size ? `Page 1 becomes ${pixel_size}.` : undefined}>
              {#snippet children({ id })}
                <Select {id} size="sm" class="w-36" options={SCALES} bind:value={data.value.export.scale} />
              {/snippet}
            </SettingRow>
          </Group>
          <Group title="Pages">
            <SettingRow label="Every page" description={`${loaded.count} ${loaded.count === 1 ? "page" : "pages"}`}>
              {#snippet children({ id })}
                <Switch {id} bind:checked={all_pages} />
              {/snippet}
            </SettingRow>
            {#if !all_pages}
              <SettingRow label="Pages" description={pages.error ?? "Like 1-3, 5"}>
                {#snippet children({ id, describedby })}
                  <Input {id} aria-describedby={describedby} aria-invalid={!!pages.error} class="w-44 font-mono" bind:value={ranges} />
                {/snippet}
              </SettingRow>
            {/if}
          </Group>
        </div>
      </div>
    {/if}
  </div>

  <StatusBar>
    {#if loaded}
      <span>{pages.list.length} of {loaded.count} {loaded.count === 1 ? "page" : "pages"}</span>
      <span>{data.value.export.format.toUpperCase()} · {data.value.export.scale}×</span>
    {:else}
      <span>No PDF</span>
    {/if}
  </StatusBar>
</DropZone>
