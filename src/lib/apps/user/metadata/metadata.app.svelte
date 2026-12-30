<script lang="ts">
  import kernel, { type FilesService, type NotificationsService } from "$lib/core/api";
  import { get_app_context } from "$lib/core/contexts/app";
  import { paste_files } from "$kit/utils/paste";
  import { DownloadButton, OpenButton } from "$lib/core/components/device";
  import { Checkbox, EmptyState, IconButton, Section, Spinner, StatusBar, Toolbar } from "$lib/core/components/ui";
  import { parent_path } from "$lib/core/api/services/files/path";
  import { cn, error_message, format_bytes } from "$lib/core/utils";
  import type { DownloadFile } from "$lib/core/utils/download";
  import { results_folder } from "$lib/core/utils/results-folder";
  import {
    ArrowSquareOut as ArrowSquareOutIcon,
    Binary as BinaryIcon,
    FileMagnifyingGlass as FileMagnifyingGlassIcon,
    Warning as WarningIcon,
  } from "phosphor-svelte";
  import { untrack } from "svelte";
  import { APP_ID, open_in_hex, write_at, write_new } from "./files";
  import { inspect, type Inspection } from "./inspect";
  import { strip_metadata, stripped_name } from "./strip";
  import { report_error } from "$kit/utils/report-error";

  const ACCEPT = ["image/jpeg", "image/png", "image/webp", ".jpg", ".jpeg", ".png", ".webp", ".pdf", "application/pdf"];

  const { path }: { path?: string } = $props();
  const { window: win } = get_app_context();
  const files = $derived(kernel.service<FilesService>("files"));
  const notifications = $derived(kernel.service<NotificationsService>("notifications"));

  let file = $state.raw<File | null>(null);
  let source = $state<string | null>(null);
  let found = $state.raw<Inspection | null>(null);
  let loading = $state(false);
  let error = $state<string | null>(null);
  let keep_orientation = $state(true);
  let saving = $state(false);
  let dragging = $state(false);
  let root: HTMLDivElement | null = $state(null);

  const can_strip = $derived(found !== null && found.format !== "pdf");
  let token = 0;

  async function load(next: File, at: string | null) {
    const mine = ++token;
    loading = true;
    error = null;
    try {
      const result = await inspect(new Uint8Array(await next.arrayBuffer()), next.name);
      if (mine !== token) return;
      file = next;
      source = at;
      found = result;
    } catch (reason) {
      if (mine !== token) return;
      file = null;
      found = null;
      error = error_message(reason);
    } finally {
      if (mine === token) loading = false;
    }
  }

  async function open_path(target: string) {
    const opened = await files.get_file(target).catch(() => null);
    if (opened) return load(opened, target);
    found = null;
    error = `File not found: ${target}`;
  }

  const start_path = $derived(source ? parent_path(source) : undefined);
  const open = (paths: string[]) => void open_path(paths[0]);

  const initial = untrack(() => path);
  if (initial) void open_path(initial);

  $effect(() => win.set_title(file?.name ?? null));

  /** Read again at save time: another app may have saved over the file since it was opened, which makes `file` unreadable. */
  async function strip(opened: File) {
    const from = (source && (await files.get_file(source).catch(() => null))) || opened;
    return strip_metadata(new Uint8Array(await from.arrayBuffer()), { keep_orientation });
  }

  async function result_file(): Promise<DownloadFile | null> {
    if (!file) return null;
    const { name, type } = file;
    const { bytes } = await strip(file);
    return { name: stripped_name(name), blob: new Blob([bytes as BlobPart], { type }) };
  }

  async function save(pick: boolean) {
    if (!file || saving) return;
    const name = stripped_name(file.name);
    saving = true;
    try {
      const { bytes, removed } = await strip(file);
      let target: string | null;
      if (pick) {
        target = await win.pick_save({ title: "Save the clean copy", name, accept: ACCEPT, start_path });
        if (!target) return;
        await write_at(target, bytes);
      } else target = await write_new(await results_folder(source, "Pictures"), name, bytes);
      const path = target;
      notifications.notify(APP_ID, {
        title: removed === 1 ? "Removed 1 metadata block" : `Removed ${removed} metadata blocks`,
        message: path,
        actions: [{ label: "Open", on_click: () => void open_path(path) }],
      });
    } catch (reason) {
      report_error(APP_ID, "Couldn't strip the metadata", reason);
    } finally {
      saving = false;
    }
  }

  function on_drop(event: DragEvent) {
    event.preventDefault();
    dragging = false;
    const dropped = event.dataTransfer?.files[0];
    if (dropped) void load(dropped, null);
  }

  function on_dragover(event: DragEvent) {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    dragging = true;
  }

  function on_dragleave(event: DragEvent) {
    if (!root?.contains(event.relatedTarget as Node | null)) dragging = false;
  }
</script>

{#snippet open_actions()}
  <OpenButton variant="primary" accept={ACCEPT} onopen={open} />
{/snippet}

<div
  bind:this={root}
  {@attach paste_files({ win, accept: ACCEPT, onfiles: ([file]) => void load(file, null) })}
  role="presentation"
  class={cn("relative h-full", dragging && "ring-2 ring-primary ring-inset")}
  ondragover={on_dragover}
  ondragleave={on_dragleave}
  ondrop={on_drop}
>
  {#if error}
    <EmptyState icon={WarningIcon} tone="error" title="Couldn't read the file" description={error} actions={open_actions} />
  {:else if !found || !file}
    {#if !loading}
      <EmptyState
        icon={FileMagnifyingGlassIcon}
        title="No file open"
        description="Open a JPEG, PNG, WebP or PDF to see what it says about itself. You can also drop or paste one here."
        actions={open_actions}
      />
    {/if}
  {:else}
    <div class="grid h-full grid-rows-[auto_1fr_auto]">
      <Toolbar>
        <OpenButton icon_only size="sm" accept={ACCEPT} {start_path} onopen={open} />
        <span class="min-w-0 flex-1 truncate px-1 text-ui font-medium">{file.name}</span>
        {#if source}
          <IconButton label="Raw bytes in Hex Viewer" size="sm" onclick={() => open_in_hex(source!)}><BinaryIcon weight="bold" /></IconButton>
        {/if}
        {#if can_strip}
          {#if found.orientation !== 1}
            <label class="flex items-center gap-1.5 px-1 text-ui">
              <Checkbox bind:checked={keep_orientation} />
              Keep orientation
            </label>
          {/if}
          <DownloadButton
            size="sm"
            variant="primary"
            class="ml-auto"
            label="Download clean copy"
            disabled={found.removable === 0}
            busy={saving}
            results={result_file}
            onsave={() => save(false)}
            onsave_as={() => save(true)}
          />
        {/if}
      </Toolbar>

      <div class="min-h-0 overflow-auto">
        <div class="mx-auto flex max-w-3xl flex-col gap-5 p-3 @sm:p-5">
          {#each found.groups as group (group.title)}
            <Section title={group.title} flush>
              <dl class="divide-y divide-foreground/8 rounded-xl bg-background-light ring-1 ring-foreground/8">
                {#each group.rows as row, index (index)}
                  <div class="grid gap-x-4 gap-y-0.5 px-4 py-2 @sm:grid-cols-[min(11rem,35%)_1fr] @sm:items-baseline">
                    <dt class="text-2xs text-foreground/65 @sm:text-ui">{row.label}</dt>
                    <dd class="flex min-w-0 items-baseline gap-2 text-ui select-text">
                      <span class="min-w-0 break-words">{row.value}</span>
                      {#if row.href}
                        <a class="inline-flex shrink-0 items-center gap-1 text-primary hover:opacity-85" href={row.href} target="_blank" rel="noopener noreferrer">
                          Map <ArrowSquareOutIcon class="size-3.5" weight="bold" />
                        </a>
                      {/if}
                      {#if row.offset !== undefined && source}
                        <button type="button" class="shrink-0 text-primary hover:opacity-85" onclick={() => open_in_hex(source!, row.offset)}>Hex</button>
                      {/if}
                    </dd>
                  </div>
                {/each}
              </dl>
            </Section>
          {/each}
        </div>
      </div>

      <StatusBar>
        <span>{found.format.toUpperCase()}</span>
        <span>{format_bytes(file.size)}</span>
        {#if can_strip}<span>{found.removable === 0 ? "No metadata to strip" : `${found.removable} to strip`}</span>{/if}
      </StatusBar>
    </div>
  {/if}

  {#if loading && !found}
    <div class="absolute inset-0 grid place-items-center bg-background"><Spinner label="Reading the file" /></div>
  {/if}
</div>
