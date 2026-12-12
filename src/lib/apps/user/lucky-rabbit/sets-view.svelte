<script lang="ts">
  import kernel, { type DialogsService, type MenuItem } from "$lib/core/api";
  import { get_app_context } from "$lib/core/contexts/app";
  import { Button, EmptyState, IconButton, Section } from "$lib/core/components/ui";
  import { DrawPresetEditor } from "$kit/components/draw-presets";
  import { MAX_DRAW_PRESETS, check_preset, move, new_draft, to_draft, type DrawPreset, type DrawPresetDraft } from "$kit/utils/draws";
  import {
    ArrowDown as ArrowDownIcon,
    ArrowUp as ArrowUpIcon,
    DotsThree as DotsThreeIcon,
    PencilSimple as PencilSimpleIcon,
    Plus as PlusIcon,
    Ticket as TicketIcon,
    Trash as TrashIcon,
  } from "phosphor-svelte";
  import { missing_starters, type LuckyStorage } from "./storage";

  let { data }: { data: { value: LuckyStorage } } = $props();

  const { window: win } = get_app_context();
  const dialogs = $derived(kernel.service<DialogsService>("dialogs"));

  let draft = $state<DrawPresetDraft | null>(null);

  const sets = $derived(data.value.sets);
  const missing = $derived(missing_starters(sets));
  const editing = $derived(draft !== null && sets.some((set) => set.id === draft?.id));

  $effect(() => {
    if (!draft) return;
    return win.on_back(() => {
      draft = null;
      return true;
    });
  });

  function save(set: DrawPreset) {
    data.value.sets = sets.some((item) => item.id === set.id) ? sets.map((item) => (item.id === set.id ? set : item)) : [...sets, set];
    draft = null;
  }

  async function remove(set: DrawPreset) {
    const confirmed = await win.confirm(`Delete “${set.name}”?`, {
      detail: "Casts already made keep their numbers. This can't be undone.",
      confirm_label: "Delete",
      danger: true,
    });
    if (confirmed) data.value.sets = data.value.sets.filter((item) => item.id !== set.id);
  }

  async function open_menu(event: MouseEvent, set: DrawPreset, index: number) {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const items: MenuItem[] = [
      { id: "edit", label: "Edit", icon: PencilSimpleIcon },
      ...(sets.length > 1
        ? [
            { id: "up", label: "Move up", icon: ArrowUpIcon, disabled: index === 0 },
            { id: "down", label: "Move down", icon: ArrowDownIcon, disabled: index === sets.length - 1 },
          ]
        : []),
      { separator: true },
      { id: "delete", label: "Delete", icon: TrashIcon, danger: true },
    ];
    const choice = await dialogs.menu(items, { anchor: { x: rect.left, y: rect.bottom + 4 } });
    if (choice === "edit") draft = to_draft(set);
    else if (choice === "up") data.value.sets = move(sets, index, -1);
    else if (choice === "down") data.value.sets = move(sets, index, 1);
    else if (choice === "delete") void remove(set);
  }

  function add_starters() {
    data.value.sets = [...sets, ...missing];
  }
</script>

{#if draft}
  <DrawPresetEditor bind:draft={() => draft!, (value) => (draft = value)} {editing} noun="set" placeholder="My numbers" onsave={save} oncancel={() => (draft = null)} />
{:else if sets.length === 0}
  <EmptyState icon={TicketIcon} title="No sets yet" description="A set is one or more lists of numbers drawn at once, like a lottery ticket.">
    {#snippet actions()}
      <Button variant="primary" onclick={() => (draft = new_draft())}><PlusIcon weight="bold" />New set</Button>
      <Button onclick={add_starters}>Add starter sets</Button>
    {/snippet}
  </EmptyState>
{:else}
  <div class="flex flex-wrap items-center gap-3">
    {#if sets.length < MAX_DRAW_PRESETS}
      <Button variant="primary" onclick={() => (draft = new_draft())}><PlusIcon weight="bold" />New set</Button>
    {/if}
    {#if missing.length > 0}
      <Button onclick={add_starters}>Add starter sets</Button>
    {/if}
  </div>

  <Section title="Sets" description="Each cast draws numbers for one set. Lucky Rabbit keeps its own sets.">
    {#each sets as set, index (set.id)}
      {@const checked = check_preset(to_draft(set), "set")}
      <div class="flex items-center gap-3 px-4 py-3">
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
          <p class="truncate text-ui font-medium">{set.name}</p>
          <p class="truncate font-mono text-2xs text-foreground/65 tabular-nums">{set.lists.map((list) => `${list.count} of ${list.min}–${list.max}`).join(" + ")}</p>
          {#if !checked.ok}<p class="text-2xs text-error">{checked.error}</p>{/if}
        </div>
        <IconButton label="More for “{set.name}”" size="sm" onclick={(event) => open_menu(event, set, index)}><DotsThreeIcon weight="bold" /></IconButton>
      </div>
    {/each}
  </Section>
{/if}
