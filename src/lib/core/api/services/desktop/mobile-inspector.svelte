<script lang="ts">
  import type { InspectorProps, MobileDesktopService } from "$lib/core/api";
  import { InspectorStat, InspectorStats, InspectorTable } from "$lib/core/components/inspector";

  let { service, detailed }: InspectorProps<MobileDesktopService> = $props();

  const pages = $derived(service.pages());
  const entries = $derived(pages.flatMap((page, screen) => page.map((item) => ({ item, screen }))));
</script>

<InspectorStats>
  <InspectorStat label="Entries" value={entries.length} />
  <InspectorStat label="Saved screens" value={pages.length} />
</InspectorStats>

{#if detailed}
  <InspectorTable columns={["Screen", "Entry", "Kind"]} empty={entries.length === 0} empty_text="Desktop folder is empty.">
    {#each entries as { item, screen } (item.name)}
      <tr>
        <td>{screen + 1}</td>
        <td class="font-sans">{item.name}</td>
        <td>{item.kind}{#if item.kind === "widget"} {item.size.w}×{item.size.h}{/if}</td>
      </tr>
    {/each}
  </InspectorTable>
{/if}
