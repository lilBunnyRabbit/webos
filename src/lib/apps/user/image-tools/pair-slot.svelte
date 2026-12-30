<script lang="ts">
  import { OpenButton } from "$lib/core/components/device";
  import { Spinner } from "$lib/core/components/ui";
  import type { ImagePair, Slot } from "./pair.svelte";

  interface Props {
    pair: ImagePair;
    slot: Slot;
    label: string;
  }

  const { pair, slot, label }: Props = $props();
  const image = $derived(pair.images[slot]);
</script>

<div class="flex h-9 items-center gap-1 rounded-md pl-2 hover:bg-foreground/6">
  <span class="w-14 shrink-0 text-2xs font-medium text-foreground/65">{label}</span>
  {#if pair.loading[slot]}
    <span class="flex-1"><Spinner label="Loading {label.toLowerCase()}" /></span>
  {:else if image}
    <span class="min-w-0 flex-1 truncate text-ui" title={image.path ?? image.name}>{image.name}</span>
    <span class="shrink-0 font-mono text-2xs text-foreground/65 tabular-nums">{image.bitmap.width}×{image.bitmap.height}</span>
  {:else}
    <span class="min-w-0 flex-1 truncate text-ui text-foreground/65">None</span>
  {/if}
  <OpenButton icon_only size="sm" label="Open the {label.toLowerCase()} image" accept={["image/*"]} multiple start_path={pair.start_path} onopen={(paths) => pair.open(slot, paths)} />
</div>
