<script lang="ts">
  import kernel, { type AppsService } from "$lib/core/api";
  import { DropZone } from "$kit/components/drop-zone";
  import { DownloadButton, OpenButton } from "$lib/core/components/device";
  import { Input, Section as Group, Segmented, SettingRow, StatusBar, Toolbar } from "$lib/core/components/ui";
  import { get_app_context } from "$lib/core/contexts/app";
  import { FilePdf as FilePdfIcon } from "phosphor-svelte";
  import { untrack, type Snippet } from "svelte";
  import { z } from "zod";
  import { download_report, run_job, type JobReport } from "./job";
  import { part_name, parts_zip_name } from "./naming";
  import { PdfSplitter } from "./pdf";
  import { PDF_ACCEPT, pdf_file, write_into } from "./pdf-files";
  import PdfPlaceholder from "./pdf-placeholder.svelte";
  import { PdfSlot } from "./pdf-slot.svelte";
  import { chunks, default_ranges, every_page, flatten_groups, parse_ranges } from "./ranges";
  import { parent_path } from "$lib/core/api/services/files/path";
  import type { DownloadFile } from "$lib/core/utils/download";

  const { picker, initial_paths, active }: { picker: Snippet; initial_paths: string[]; active: boolean } = $props();
  const { app_id, window: win, storage } = get_app_context();
  const apps = $derived(kernel.service<AppsService>("apps"));

  const Mode = { RANGES: "ranges", EXTRACT: "extract", EACH: "each", CHUNKS: "chunks" } as const;
  type Mode = (typeof Mode)[keyof typeof Mode];
  const MODES = [
    { value: Mode.RANGES, label: "Ranges" },
    { value: Mode.EXTRACT, label: "Extract" },
    { value: Mode.EACH, label: "Every page" },
    { value: Mode.CHUNKS, label: "Every N" },
  ];

  const mode = storage.window<Mode>("split-mode", Mode.RANGES, z.enum([Mode.RANGES, Mode.EXTRACT, Mode.EACH, Mode.CHUNKS]));
  /** `null` until typed in: then the default follows the open PDF, so a short one never starts on an error. */
  let typed_ranges = $state<string | null>(null);
  let size = $state(2);
  let busy = $state(false);

  const slot = new PdfSlot();
  const loaded = $derived(slot.loaded);
  $effect(() => () => slot.close());

  const first = untrack(() => initial_paths[0]);
  if (first) void slot.open(first);

  const ranges = $derived(typed_ranges ?? default_ranges(loaded?.count ?? 0));

  const plan = $derived.by((): { groups: number[][]; error: string | null } => {
    if (!loaded) return { groups: [], error: null };
    if (mode.value === Mode.EACH) return { groups: every_page(loaded.count), error: null };
    if (mode.value === Mode.CHUNKS) return { groups: chunks(loaded.count, size), error: size >= 1 ? null : "Enter how many pages go in each file" };
    const parsed = parse_ranges(ranges, loaded.count);
    if (!parsed.ok) return { groups: [], error: parsed.error };
    return { groups: mode.value === Mode.EXTRACT ? [flatten_groups(parsed.groups)] : parsed.groups, error: null };
  });

  const DESCRIPTIONS: Record<Mode, string> = {
    ranges: "One file per range: “1-3, 5” makes two files.",
    extract: "The listed pages, in that order, as one file.",
    each: "Every page as its own file.",
    chunks: "A new file every N pages.",
  };

  const start_path = $derived(loaded?.source.path ? parent_path(loaded.source.path) : undefined);
  const open = (paths: string[]) => void slot.open(paths[0]);

  async function split(write: (index: number, name: string, bytes: Uint8Array) => void | Promise<void>, report: (count: number) => JobReport): Promise<boolean> {
    if (!loaded || !plan.groups.length || busy) return false;
    const { source, bytes } = loaded;
    const groups = plan.groups;
    busy = true;
    const ok = await run_job(
      app_id,
      `Splitting ${source.name}`,
      () => {
        const splitter = new PdfSplitter(bytes, source.name);
        return groups.map((pages, index) => ({
          name: part_name(source.name, pages),
          status: pages.length === 1 ? `page ${pages[0]}` : `${pages.length} pages`,
          async run() {
            await write(index, part_name(source.name, pages), await splitter.part(pages));
          },
        }));
      },
      () => report(groups.length)
    );
    busy = false;
    return ok;
  }

  const zip_name = $derived(parts_zip_name(loaded?.source.name ?? ""));

  async function result_files(): Promise<DownloadFile[] | null> {
    const files: DownloadFile[] = [];
    const zip = zip_name;
    const ok = await split(
      (index, name, bytes) => void (files[index] = pdf_file(name, bytes)),
      () => download_report(app_id, "PDF split", files, zip)
    );
    return ok ? files : null;
  }

  async function save_as() {
    const folder = await win.pick_directory({ title: "Save the parts into", start_path: start_path ?? "/home" });
    if (!folder) return;
    await split(
      async (_, name, bytes) => void (await write_into(folder, name, bytes)),
      (count) => ({ title: "PDF split", message: `${count} ${count === 1 ? "file" : "files"} in ${folder}`, actions: [{ label: "Show", on_click: () => apps.open(folder) }] })
    );
  }
</script>

<DropZone label="Drop a PDF to split it" accept={PDF_ACCEPT} {active} class="grid h-full grid-rows-[auto_1fr_auto]" ondrop={(sources) => void slot.open(sources[0])}>
  <Toolbar>
    {@render picker()}
    <OpenButton icon_only size="sm" label="Open a PDF" accept={PDF_ACCEPT} {start_path} onopen={open} />
    <span class="min-w-0 flex-1 truncate px-1 text-ui font-medium">{loaded?.source.name ?? ""}</span>
    {#if loaded}
      <DownloadButton variant="primary" size="sm" disabled={!!plan.error || !plan.groups.length} {busy} results={result_files} {zip_name} onsave_as={save_as} />
    {/if}
  </Toolbar>

  <div class="min-h-0 overflow-auto">
    {#if !loaded}
      <PdfPlaceholder
        {slot}
        tool="split"
        title="Split a PDF into parts"
        description="Splits by page ranges, pulls out the pages you need, or gives every page its own file."
        steps={["Open a PDF", "Type the ranges or pick a mode", "Download the parts"]}
        onopen={open}
      />
    {:else}
      <div class="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-5 @md:px-6">
        <Group title="How to split" description={DESCRIPTIONS[mode.value]}>
          <div class="overflow-x-auto px-4 py-3"><Segmented label="Split mode" options={MODES} bind:value={mode.value} /></div>
          {#if mode.value === Mode.RANGES || mode.value === Mode.EXTRACT}
            <SettingRow label="Pages" description={plan.error ?? `1 to ${loaded.count}. Use commas between ranges; “8-” runs to the end.`}>
              {#snippet children({ id, describedby })}
                <Input {id} aria-describedby={describedby} aria-invalid={!!plan.error} class="w-44 font-mono" bind:value={() => ranges, (value) => (typed_ranges = value)} placeholder="1-3, 5" />
              {/snippet}
            </SettingRow>
          {:else if mode.value === Mode.CHUNKS}
            <SettingRow label="Pages per file">
              {#snippet children({ id })}
                <Input {id} type="number" min="1" max={loaded?.count} class="w-24 font-mono" bind:value={size} />
              {/snippet}
            </SettingRow>
          {/if}
        </Group>

        <Group title="Files" description={plan.groups.length ? `${plan.groups.length === 1 ? "1 file" : `${plan.groups.length} files, downloaded as one zip`}.` : "Fix the pages above to see the files."}>
          {#if plan.groups.length}
            <ul class="max-h-72 overflow-auto py-1">
              {#each plan.groups.slice(0, 200) as group, index (index)}
                <li class="flex h-8 items-center gap-2 px-4">
                  <FilePdfIcon weight="duotone" class="size-4 shrink-0 text-foreground/70" />
                  <span class="min-w-0 flex-1 truncate text-ui">{part_name(loaded.source.name, group)}</span>
                  <span class="shrink-0 font-mono text-2xs text-foreground/65 tabular-nums">{group.length} {group.length === 1 ? "page" : "pages"}</span>
                </li>
              {/each}
              {#if plan.groups.length > 200}<li class="px-4 py-1 text-2xs text-foreground/65">and {plan.groups.length - 200} more</li>{/if}
            </ul>
          {/if}
        </Group>
      </div>
    {/if}
  </div>

  <StatusBar>
    {#if loaded}
      <span>{loaded.count} {loaded.count === 1 ? "page" : "pages"}</span>
      <span>{plan.groups.length} {plan.groups.length === 1 ? "file" : "files"}</span>
    {:else}
      <span>No PDF</span>
    {/if}
  </StatusBar>
</DropZone>
