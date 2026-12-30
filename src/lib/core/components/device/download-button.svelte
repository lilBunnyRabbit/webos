<script lang="ts">
  import { Check as CheckIcon, DownloadSimple as DownloadSimpleIcon, FloppyDisk as FloppyDiskIcon, FolderOpen as FolderOpenIcon } from "phosphor-svelte";
  import kernel, { NotificationType, type NotificationsService } from "$lib/core/api";
  import { get_app_context } from "$lib/core/contexts/app";
  import { error_message } from "$lib/core/utils";
  import { download_files, type DownloadFile } from "$lib/core/utils/download";
  import SplitButton, { type SplitItem, type SplitLook } from "./split-button.svelte";

  type Results = DownloadFile | DownloadFile[] | null;

  interface Props extends SplitLook {
    /** Makes the results on click, so nothing is encoded before it's wanted. `null` when there's nothing to send. */
    results: () => Results | Promise<Results>;
    /** The archive's name when there are several results. */
    zip_name?: string;
    /** Saves into WebOS without asking where. */
    onsave?: () => void | Promise<void>;
    /** Saves into WebOS through the save picker. */
    onsave_as?: () => void | Promise<void>;
    label?: string;
  }

  // Needs an app window around it: a failed download is reported as that app.
  let { results, zip_name = "download.zip", onsave, onsave_as, label = "Download", busy = false, ...look }: Props = $props();

  const { app_id } = get_app_context();
  const notifications = $derived(kernel.service<NotificationsService>("notifications"));

  let working = $state(false);
  let sent = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => () => clearTimeout(timer));

  const items = $derived.by(() => {
    const list: SplitItem[] = [];
    if (onsave) list.push({ label: "Save to WebOS files", icon: FloppyDiskIcon, run: onsave });
    if (onsave_as) list.push({ label: onsave ? "Save as…" : "Save to WebOS files…", icon: onsave ? FolderOpenIcon : FloppyDiskIcon, run: onsave_as });
    return list;
  });

  async function download() {
    working = true;
    try {
      const made = await results();
      const files = made === null ? [] : Array.isArray(made) ? made : [made];
      if (!(await download_files(files, zip_name, { app_id }))) return;
      sent = true;
      clearTimeout(timer);
      timer = setTimeout(() => (sent = false), 1200);
    } catch (reason) {
      console.error(`[${app_id}] Couldn't download`, reason);
      notifications.notify(app_id, { type: NotificationType.ERROR, title: "Couldn't download", message: error_message(reason) });
    } finally {
      working = false;
    }
  }
</script>

<SplitButton
  {...look}
  {label}
  tooltip="{label} to this device"
  icon={sent ? CheckIcon : DownloadSimpleIcon}
  busy={busy || working}
  onclick={download}
  menu_label="Save somewhere else"
  {items}
/>
