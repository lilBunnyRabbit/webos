<script lang="ts" module>
  import type { ButtonVariants, IconComponent } from "$lib/core/components/ui";

  export interface SplitItem {
    label: string;
    icon: IconComponent;
    run: () => void | Promise<void>;
  }

  /** What `OpenButton` and `DownloadButton` share with their callers. */
  export interface SplitLook {
    icon_only?: boolean;
    variant?: ButtonVariants["variant"];
    size?: ButtonVariants["size"];
    disabled?: boolean;
    /** Shows a spinner for the icon and takes no clicks. */
    busy?: boolean;
    class?: string;
    /** For the main part, from the row it sits in (`SettingRow`). */
    id?: string;
    "aria-describedby"?: string;
  }
</script>

<script lang="ts">
  import { CaretDown as CaretDownIcon } from "phosphor-svelte";
  import kernel, { type DialogsService } from "$lib/core/api";
  import { button, Spinner } from "$lib/core/components/ui";
  import { cn } from "$lib/core/utils";

  interface Props extends SplitLook {
    /** The text, or the accessible name with `icon_only`. */
    label: string;
    tooltip: string;
    icon: IconComponent;
    onclick: () => void;
    menu_label: string;
    /** Empty: a plain button without the arrow. */
    items: SplitItem[];
  }

  let {
    label,
    tooltip,
    icon: Icon,
    icon_only = false,
    variant = "secondary",
    size = "md",
    disabled = false,
    busy = false,
    onclick,
    menu_label,
    items,
    class: class_name,
    id,
    "aria-describedby": describedby,
  }: Props = $props();

  const dialogs = $derived(kernel.service<DialogsService>("dialogs"));
  let group = $state<HTMLElement>();

  async function open_menu() {
    const box = group!.getBoundingClientRect();
    const choice = await dialogs.menu(
      items.map((item, index) => ({ id: String(index), label: item.label, icon: item.icon })),
      { anchor: { x: box.left, y: box.bottom + 4 } }
    );
    if (choice !== null) await items[Number(choice)].run();
  }

  // Wide enough for a thumb on touch, slim beside the main part with a mouse.
  const ARROW = { sm: "w-6 pointer-coarse:w-10", md: "w-7 pointer-coarse:w-11", lg: "w-9 pointer-coarse:w-11" };
</script>

<div bind:this={group} role="group" aria-label={label} class={cn("inline-flex max-w-full shrink-0 gap-px", class_name)}>
  <button
    type="button"
    {id}
    aria-describedby={describedby}
    title={tooltip}
    aria-label={icon_only ? label : undefined}
    disabled={disabled || busy}
    class={button({ variant, size, icon: icon_only, class: cn("min-w-0", !icon_only && "flex-1", items.length && "rounded-e-none") })}
    {onclick}
  >
    {#if busy}<Spinner class="text-current" />{:else}<Icon weight="bold" />{/if}
    {#if !icon_only}<span class="truncate">{label}</span>{/if}
  </button>
  {#if items.length}
    <button
      type="button"
      title={menu_label}
      aria-label={menu_label}
      aria-haspopup="menu"
      disabled={disabled || busy}
      class={button({ variant, size, icon: true, class: cn("rounded-s-none [&_svg]:size-3", ARROW[size]) })}
      onclick={open_menu}
    >
      <CaretDownIcon weight="bold" />
    </button>
  {/if}
</div>
