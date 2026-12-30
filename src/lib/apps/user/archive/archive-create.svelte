<script lang="ts">
  import kernel, { NotificationType, type NotificationsService, type TaskJob } from "$lib/core/api";
  import { DownloadButton } from "$lib/core/components/device";
  import SplitButton from "$lib/core/components/device/split-button.svelte";
  import { choose_from_clipboard } from "$lib/core/components/clipboard/paste";
  import { Button, EmptyState, IconButton, Segmented, Separator, StatusBar, Toolbar } from "$lib/core/components/ui";
  import { get_app_context } from "$lib/core/contexts/app";
  import { empty_storage, storage_schema } from "./storage";
  import { format_bytes } from "$lib/core/utils";
  import { pick_device_files } from "$lib/core/utils/device-file";
  import {
    ClipboardText as ClipboardTextIcon,
    File as FileIcon,
    FilePlus as FilePlusIcon,
    FileZip as FileZipIcon,
    Folder as FolderIcon,
    FolderPlus as FolderPlusIcon,
    Stop as StopIcon,
    Trash as TrashIcon,
    X as XIcon,
  } from "phosphor-svelte";
  import { untrack, type Snippet } from "svelte";
  import { device_item, item_at } from "$lib/core/utils/zip/files";
  import { add_item, archive_name, parent_path, type CreateItem } from "$lib/core/utils/zip/create";
  import { Method } from "$lib/core/utils/zip/format";
  import { zip_items } from "$lib/core/utils/zip/operations";
  import type { DownloadFile } from "$lib/core/utils/download";
  import { is_temporary_path } from "$lib/core/api/services/files/hierarchy";
  import { zip_in_memory } from "./zip-in-memory";
  import { report_error } from "$kit/utils/report-error";

  const { tabs, initial_paths }: { tabs: Snippet; initial_paths: string[] } = $props();

  const { app_id, window: win, storage } = get_app_context();
  const notifications = $derived(kernel.service<NotificationsService>("notifications"));

  const METHODS = [
    { value: "deflate", label: "Deflate" },
    { value: "store", label: "Store" },
  ];
  const data = storage.file("storage.json", empty_storage(), storage_schema);

  let items = $state.raw<CreateItem[]>([]);
  let adding = $state(0);
  let job = $state<TaskJob | null>(null);

  const total = $derived(items.reduce((sum, item) => sum + item.size, 0));
  const file_count = $derived(items.reduce((sum, item) => sum + item.files, 0));
  const start_path = $derived(items.find((item) => item.path)?.path);

  function add(item: CreateItem) {
    items = add_item(items, item);
  }

  async function add_paths(paths: string[]) {
    adding++;
    try {
      for (const path of paths) {
        const item = await item_at(path);
        if (item) add(item);
        else notifications.notify(app_id, { type: NotificationType.WARNING, title: "Nothing to add", message: `${path} no longer exists.` });
      }
    } catch (error) {
      report_error(app_id, "Couldn't add that", error);
    } finally {
      adding--;
    }
  }

  const initial = untrack(() => initial_paths);
  if (initial.length) add_paths(initial);

  async function pick_files() {
    const chosen = await win.pick_file({ title: "Add to the archive", multiple: true, start_path: start_path ? parent_path(start_path) : undefined });
    if (chosen.length) add_paths(chosen);
  }

  async function pick_folder() {
    const chosen = await win.pick_directory({ title: "Add a folder to the archive", start_path: start_path ? parent_path(start_path) : undefined });
    if (chosen) add_paths([chosen]);
  }

  async function pick_device() {
    for (const file of await pick_device_files({ multiple: true })) add(device_item(file));
  }

  async function paste() {
    for (const { file, path } of (await choose_from_clipboard(win.id, { multiple: true })) ?? []) {
      if (path) await add_paths([path]);
      else add(device_item(file));
    }
  }

  const zip_method = $derived(data.value.method === "store" ? Method.STORE : Method.DEFLATE);

  async function result(): Promise<DownloadFile | null> {
    if (!items.length || job) return null;
    const name = archive_name(items);
    const blob = await zip_in_memory(items, name, zip_method, { app_id, on_job: (next) => (job = next) });
    return blob && { name, blob };
  }

  function remove(id: string) {
    items = items.filter((item) => item.id !== id);
  }

  async function save() {
    if (!items.length || job) return;
    const path = await win.pick_save({ name: archive_name(items), accept: [".zip"], start_path: start_path ? parent_path(start_path) : "/home", title: "Save archive as" });
    if (!path) return;

    await zip_items(items, path, zip_method, { app_id, on_job: (next) => (job = next) });
  }
</script>

<!-- Not OpenButton: device files are packed from where they are, without a copy in /tmp. -->
{#snippet add_button(small: boolean)}
  <SplitButton
    icon_only={small}
    size={small ? "sm" : "md"}
    variant={small ? "secondary" : "primary"}
    disabled={!!job}
    label="Add files…"
    tooltip="Add files from this device"
    icon={FilePlusIcon}
    onclick={pick_device}
    menu_label="Add from somewhere else"
    items={[
      { label: "From WebOS files…", icon: FolderIcon, run: pick_files },
      { label: "Folder from WebOS files…", icon: FolderPlusIcon, run: pick_folder },
      { label: "Paste…", icon: ClipboardTextIcon, run: paste },
    ]}
  />
{/snippet}

<div class="grid h-full grid-rows-[auto_1fr_auto]">
  <Toolbar>
    {@render tabs()}
    <span class="min-w-0 flex-1"></span>
    {@render add_button(true)}
    <Separator vertical class="hidden @lg:block" />
    <Segmented size="sm" label="Compression" options={METHODS} bind:value={data.value.method} />
    {#if job}
      <Button size="sm" onclick={() => job?.cancel()}><StopIcon weight="fill" /> Cancel</Button>
    {:else}
      <DownloadButton variant="primary" size="sm" disabled={!items.length || adding > 0} results={result} onsave_as={save} />
    {/if}
  </Toolbar>

  <div class="min-h-0 overflow-auto">
    {#if !items.length && !adding}
      <EmptyState icon={FileZipIcon} title="Nothing to compress yet" description="Add files and folders, then download them as one zip. Deflate makes it smaller; Store only bundles.">
        {#snippet actions()}
          {@render add_button(false)}
        {/snippet}
      </EmptyState>
    {:else}
      <div class="flex flex-col p-2">
        <div class="flex h-8 items-center justify-between border-b border-foreground/8 px-2">
          <h3 class="text-2xs font-medium tracking-wide text-foreground/65 uppercase">In the archive</h3>
          <IconButton label="Remove all" size="sm" onclick={() => (items = [])} disabled={!!job}><TrashIcon weight="bold" /></IconButton>
        </div>
        <ul class="flex flex-col gap-0.5 pt-1">
          {#each items as item (item.id)}
            <li class="flex h-8 items-center gap-2 rounded-md pl-2 hover:bg-foreground/6 pointer-coarse:h-10">
              {#if item.directory}
                <FolderIcon weight="fill" class="size-4 shrink-0 text-primary" />
              {:else}
                <FileIcon weight="duotone" class="size-4 shrink-0 text-foreground/70" />
              {/if}
              <span class="min-w-0 flex-1 truncate text-ui" title={item.path ?? item.name}>{item.name}</span>
              <span class="mr-2 hidden max-w-48 shrink truncate font-mono text-2xs text-foreground/65 @lg:block">{item.path && !is_temporary_path(item.path) ? parent_path(item.path) : "from device"}</span>
              {#if item.directory}
                <span class="shrink-0 font-mono text-2xs text-foreground/65 tabular-nums">{item.files} {item.files === 1 ? "file" : "files"}</span>
              {/if}
              <span class="w-16 shrink-0 text-right font-mono text-2xs text-foreground/65 tabular-nums">{format_bytes(item.size)}</span>
              <IconButton label="Remove {item.name}" size="sm" onclick={() => remove(item.id)} disabled={!!job}><XIcon weight="bold" /></IconButton>
            </li>
          {/each}
          {#if adding}
            <li class="flex h-8 items-center gap-2 pl-2 text-ui text-foreground/65">
              <span class="size-4 animate-pulse rounded-sm bg-foreground/10"></span> Adding…
            </li>
          {/if}
        </ul>
      </div>
    {/if}
  </div>

  <StatusBar>
    {#if job}
      <span class="flex items-center gap-2">
        <span class="h-1 w-24 shrink-0 overflow-hidden rounded-full bg-foreground/10">
          <span class="block h-full rounded-full bg-primary transition-[width] duration-200" style:width="{job.progress * 100}%"></span>
        </span>
        Compressing · {job.message ?? ""}
      </span>
    {:else}
      <span>{file_count} {file_count === 1 ? "file" : "files"} · {format_bytes(total)}</span>
      <span class="ml-auto">{data.value.method === "store" ? "store, no compression" : "deflate"}</span>
    {/if}
  </StatusBar>
</div>
