<script lang="ts">
  import { get_app_context } from "$lib/core/contexts/app";
  import { EmptyState, Segmented, Spinner, Toolbar } from "$lib/core/components/ui";
  import { ClockCounterClockwise as ClockCounterClockwiseIcon, Clover as CloverIcon, Ticket as TicketIcon, Warning as WarningIcon } from "phosphor-svelte";
  import { z } from "zod";
  import CastView from "./cast-view.svelte";
  import HistoryView from "./history-view.svelte";
  import SetsView from "./sets-view.svelte";
  import { empty_storage, storage_schema } from "./storage";

  const VIEWS = [
    { value: "cast", label: "Cast", icon: CloverIcon },
    { value: "sets", label: "Sets", icon: TicketIcon },
    { value: "history", label: "History", icon: ClockCounterClockwiseIcon },
  ] as const;
  type View = (typeof VIEWS)[number]["value"];

  const { storage } = get_app_context();
  const data = storage.file("storage.json", empty_storage(), storage_schema);
  const view = storage.window<View>("view", "cast", z.enum(VIEWS.map((item) => item.value)));
</script>

<div class="flex h-full flex-col">
  <Toolbar>
    <Segmented size="sm" label="View" options={[...VIEWS]} bind:value={view.value} />
  </Toolbar>
  <main class="min-h-0 flex-1 overflow-y-auto">
    {#if !data.ready}
      <div class="grid h-full place-items-center"><Spinner /></div>
    {:else if data.error}
      <EmptyState
        class="h-full"
        icon={WarningIcon}
        tone="error"
        title="Couldn't read your sets and casts"
        description="{data.error}. The file is left as it is; nothing is saved until it's fixed or removed."
      />
    {:else}
      <div class="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-5 @md:px-6 @md:py-6">
        {#if view.value === "sets"}
          <SetsView {data} />
        {:else if view.value === "history"}
          <HistoryView {data} />
        {:else}
          <CastView {data} onsets={() => (view.value = "sets")} />
        {/if}
      </div>
    {/if}
  </main>
</div>
