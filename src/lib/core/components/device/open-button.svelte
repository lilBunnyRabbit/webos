<script lang="ts">
  import { ClipboardText as ClipboardTextIcon, Folder as FolderIcon, FolderOpen as FolderOpenIcon } from "phosphor-svelte";
  import kernel, { NotificationType, type FilesService, type NotificationsService } from "$lib/core/api";
  import { choose_from_clipboard } from "$lib/core/components/clipboard/paste";
  import { pasted_paths, store_device_files } from "$lib/core/components/files/picker";
  import type { IconComponent } from "$lib/core/components/ui";
  import { get_app_context } from "$lib/core/contexts/app";
  import { error_message } from "$lib/core/utils";
  import { pick_device_files } from "$lib/core/utils/device-file";
  import SplitButton, { type SplitLook } from "./split-button.svelte";

  interface Props extends SplitLook {
    /** The chosen files' WebOS paths, at least one; not called on cancel. Device and pasted files are copies in /tmp. */
    onopen?: (paths: string[]) => void;
    /**
     * For apps that take files of any size: device and pasted files as they are, in memory, with no copy in /tmp. WebOS
     * files still go to `onopen`; without it they come here too.
     */
    onfiles?: (files: File[]) => void;
    /** Extensions (".md") or MIME patterns ("image/*"). Empty = anything. */
    accept?: string[];
    multiple?: boolean;
    /** Folder the WebOS picker starts in, usually the open file's. */
    start_path?: string;
    /** Without "…", which the button adds. Also the WebOS picker's title. */
    label?: string;
    icon?: IconComponent;
  }

  // Needs an app window around it: the WebOS picker and the clipboard view are sheets of that window.
  let {
    onopen,
    onfiles,
    accept,
    multiple = false,
    start_path,
    label = multiple ? "Open files" : "Open a file",
    icon = FolderOpenIcon,
    busy = false,
    ...look
  }: Props = $props();

  const { app_id, window: win } = get_app_context();
  const files = $derived(kernel.service<FilesService>("files"));
  const notifications = $derived(kernel.service<NotificationsService>("notifications"));

  let copying = $state(false);

  async function deliver(paths: string[]) {
    if (paths.length === 0) return;
    if (onopen) return onopen(paths);
    try {
      const found = await Promise.all(paths.map((path) => files.get_file(path)));
      const gone = found.indexOf(null);
      if (gone >= 0) throw new Error(`${paths[gone]} no longer exists.`);
      onfiles?.(found.filter((file) => file !== null));
    } catch (reason) {
      report(paths.length === 1 ? "Couldn't read the file" : "Couldn't read the files", reason);
    }
  }

  function report(title: string, reason: unknown) {
    console.error(`[${app_id}] ${title}`, reason);
    notifications.notify(app_id, { type: NotificationType.ERROR, title, message: error_message(reason) });
  }

  async function from_device() {
    // Before any await: the chooser opens only on the click's user activation.
    const picked = await pick_device_files({ accept, multiple });
    if (picked.length === 0) return;
    if (onfiles) return onfiles(picked);
    // Only the copy shows as busy: a browser may close its chooser without telling us.
    copying = true;
    try {
      await deliver(await store_device_files(files, picked));
    } catch (reason) {
      report(picked.length === 1 ? "Couldn't read the file" : "Couldn't read the files", reason);
    } finally {
      copying = false;
    }
  }

  async function from_webos() {
    const options = { accept, start_path, title: label };
    if (multiple) return deliver(await win.pick_file({ ...options, multiple: true }));
    const path = await win.pick_file(options);
    if (path) deliver([path]);
  }

  async function from_clipboard() {
    try {
      const items = await choose_from_clipboard(win.id, { accept, multiple });
      if (!items?.length) return;
      if (!onfiles) return await deliver(await pasted_paths(items));
      const loose = items.filter((item) => item.path === null || !onopen);
      if (loose.length > 0) onfiles(loose.map((item) => item.file));
      await deliver(items.flatMap((item) => (onopen && item.path) || []));
    } catch (reason) {
      report("Couldn't paste", reason);
    }
  }
</script>

<SplitButton
  {...look}
  label="{label}…"
  tooltip="{label} from this device"
  {icon}
  busy={busy || copying}
  onclick={from_device}
  menu_label="{label} from somewhere else"
  items={[
    { label: "From WebOS files…", icon: FolderIcon, run: from_webos },
    { label: "Paste…", icon: ClipboardTextIcon, run: from_clipboard },
  ]}
/>
