<script lang="ts">
  import kernel, { type FilesService } from "$lib/core/api";
  import { choose_from_clipboard } from "$lib/core/components/clipboard/paste";
  import SplitButton from "$lib/core/components/device/split-button.svelte";
  import { get_app_context } from "$lib/core/contexts/app";
  import { pick_device_files } from "$lib/core/utils/device-file";
  import { ClipboardText as ClipboardTextIcon, Folder as FolderIcon, Plus as PlusIcon } from "phosphor-svelte";

  interface Props {
    /** Without "…", which the button adds. */
    label: string;
    multiple?: boolean;
    onadd: (files: File[]) => void;
  }

  // Not OpenButton: that copies the file into /tmp first, and a transfer reads a file of any size from where it is.
  let { label, multiple = false, onadd }: Props = $props();

  const { window: win } = get_app_context();
  const files = $derived(kernel.service<FilesService>("files"));

  function deliver(list: File[]) {
    if (list.length > 0) onadd(list);
  }

  async function from_device() {
    deliver(await pick_device_files({ multiple }));
  }

  async function from_webos() {
    const paths = multiple ? await win.pick_file({ title: label, multiple: true }) : [await win.pick_file({ title: label })];
    const found = await Promise.all(paths.map((path) => (path ? files.get_file(path) : null)));
    deliver(found.filter((file) => file !== null));
  }

  async function paste() {
    deliver(((await choose_from_clipboard(win.id, { multiple })) ?? []).map((item) => item.file));
  }
</script>

<SplitButton
  size="sm"
  label="{label}…"
  tooltip="{label} from this device"
  icon={PlusIcon}
  onclick={from_device}
  menu_label="{label} from somewhere else"
  items={[
    { label: "From WebOS files…", icon: FolderIcon, run: from_webos },
    { label: "Paste…", icon: ClipboardTextIcon, run: paste },
  ]}
/>
