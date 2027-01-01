<script lang="ts">
  import kernel, { display_name, type AppsService, type DesktopItem } from "$lib/core/api";
  import { cn } from "$lib/core/utils";
  import FileIcon from "../files/file-icon.svelte";
  import ShortcutIcon from "../files/shortcut-icon.svelte";
  import AppBadge from "../apps/app-badge.svelte";
  import AppProgress from "../apps/app-progress.svelte";

  /** `wallpaper={false}` where the label doesn't sit on the wallpaper (the search panel). */
  let { item, wallpaper = true, lifted = false }: { item: DesktopItem; wallpaper?: boolean; lifted?: boolean } = $props();

  const apps = $derived(kernel.service<AppsService>("apps"));
  const app_id = $derived(item.kind === "shortcut" || item.kind === "widget" ? item.app_id : null);
</script>

<!-- Same rule as the desktop: apps on a tile, files and folders bare. -->
{#if app_id}
  <span
    class={cn(
      "relative grid size-14 shrink-0 place-items-center rounded-2xl bg-background-light text-foreground shadow-raised ring-1 ring-foreground/10 transition-[scale,box-shadow] duration-150",
      lifted ? "scale-110 shadow-popover" : "group-active:scale-95"
    )}
  >
    <ShortcutIcon {app_id} badge={false} class="size-7.5" />
    <AppProgress {app_id} />
    <AppBadge {app_id} />
  </span>
{:else if item.kind === "file" || item.kind === "directory"}
  <span class={cn("grid size-14 shrink-0 place-items-center transition-[scale] duration-150", lifted ? "scale-110" : "group-active:scale-95")}>
    <FileIcon
      name={item.name}
      kind={item.kind}
      mime_type={item.kind === "file" ? item.type : undefined}
      class={cn("bare-glyph size-12", item.kind === "directory" ? "text-primary" : "text-foreground/85")}
      weight={item.kind === "directory" ? "fill" : "duotone"}
    />
  </span>
{/if}
<span
  data-wallpaper-label={wallpaper ? "" : undefined}
  class="line-clamp-2 max-w-full text-center text-xs leading-tight font-medium text-balance wrap-break-word [@container_(width<22rem)]:text-2xs/tight"
>
  {display_name(item)}{#if app_id && !apps.get(app_id)}<span class="text-error"> · missing</span>{/if}
</span>
