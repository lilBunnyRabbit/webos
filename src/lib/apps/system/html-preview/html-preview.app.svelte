<script lang="ts">
  import kernel, { type FilesService } from "$lib/core/api";
  import { DownloadButton, OpenButton } from "$lib/core/components/device";
  import { EmptyState, IconButton, Segmented, Spinner, StatusBar, Toolbar } from "$lib/core/components/ui";
  import { format_bytes, error_message } from "$lib/core/utils";
  import {
    ArrowClockwise as ArrowClockwiseIcon,
    Code as CodeIcon,
    Eye as EyeIcon,
    FileHtml as FileHtmlIcon,
    WarningCircle as WarningCircleIcon,
  } from "phosphor-svelte";
  import { untrack } from "svelte";
  import manifest from "./index";
  import { is_temporary_path } from "$lib/core/api/services/files/hierarchy";
  import { base_name, parent_path } from "$lib/core/api/services/files/path";

  const { path: initial_path }: { path?: string } = $props();

  // Starts at the launched file; "Open…" swaps it in place.
  let source = $state.raw<string | File | undefined>(untrack(() => initial_path));
  const path = $derived(typeof source === "string" ? source : undefined);
  let view = $state<"preview" | "source">("preview");
  let revision = $state(0);

  const open = (paths: string[]) => (source = paths[0]);

  const files = $derived(kernel.service<FilesService>("files"));
  // Reading `revision` makes Reload produce a new promise, which re-reads the file and remounts the iframe.
  const loading = $derived.by(() => {
    void revision;
    if (!source) return null;
    return (source instanceof File ? Promise.resolve(source) : files.get_file(source)).then(async (file) => (file ? { file, text: await file.text() } : null));
  });
  const name = $derived(source instanceof File ? source.name : (source ? base_name(source) : ""));
</script>

{#if !loading}
  <EmptyState icon={FileHtmlIcon} title="No file open" description="Pick an HTML file from your device or WebOS files.">
    {#snippet actions()}<OpenButton variant="primary" accept={manifest.associations} onopen={open} />{/snippet}
  </EmptyState>
{:else}
  {#await loading}
    <div class="grid h-full place-items-center"><Spinner label="Reading file" /></div>
  {:then loaded}
    {#if !loaded}
      <EmptyState icon={WarningCircleIcon} tone="error" title="File not found" description={path} />
    {:else}
      <div class="grid h-full grid-rows-[auto_1fr_auto]">
        <Toolbar>
          <OpenButton icon_only size="sm" accept={manifest.associations} start_path={path && parent_path(path)} onopen={open} />
          <IconButton label="Reload" size="sm" onclick={() => revision++}><ArrowClockwiseIcon weight="bold" /></IconButton>
          <span class="min-w-0 flex-1 truncate font-mono text-2xs text-foreground/80" title={path}>{path && !is_temporary_path(path) ? path : name}</span>
          <Segmented
            size="sm"
            label="View"
            bind:value={view}
            options={[
              { value: "preview", label: "Preview", icon: EyeIcon },
              { value: "source", label: "Source", icon: CodeIcon },
            ]}
          />
          <DownloadButton icon_only variant="primary" size="sm" results={() => ({ name, blob: loaded.file })} />
        </Toolbar>

        {#if view === "preview"}
          <!-- No allow-same-origin: the page runs in an opaque origin, so its scripts can't reach the OS, its storage or OPFS. -->
          <iframe srcdoc={loaded.text} sandbox="allow-scripts" title={name} class="block size-full border-0"></iframe>
        {:else}
          <pre class="min-h-0 overflow-auto p-4 font-mono text-ui leading-6 wrap-anywhere whitespace-pre-wrap">{loaded.text}</pre>
        {/if}

        <StatusBar>
          <span>{name}</span>
          <span class="ml-auto">{loaded.text.split("\n").length} lines</span>
          <span>{format_bytes(loaded.file.size)}</span>
          <span>{loaded.file.type || "text/html"}</span>
        </StatusBar>
      </div>
    {/if}
  {:catch error}
    <EmptyState icon={WarningCircleIcon} tone="error" title="Couldn't read the file" description={error_message(error)} />
  {/await}
{/if}
