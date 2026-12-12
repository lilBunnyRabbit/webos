<script lang="ts">
  import kernel, { type DialogsService, type MenuItem } from "$lib/core/api";
  import { get_app_context } from "$lib/core/contexts/app";
  import { Button, CopyButton, EmptyState, IconButton, Section } from "$lib/core/components/ui";
  import { DrawPresetEditor } from "$kit/components/draw-presets";
  import {
    ArrowDown as ArrowDownIcon,
    ArrowUp as ArrowUpIcon,
    ArrowsClockwise as ArrowsClockwiseIcon,
    DotsThree as DotsThreeIcon,
    PencilSimple as PencilSimpleIcon,
    Plus as PlusIcon,
    Ticket as TicketIcon,
    Trash as TrashIcon,
  } from "phosphor-svelte";
  import {
    MAX_DRAW_PRESETS,
    check_preset,
    draw_preset,
    draw_results_schema,
    format_draw,
    move,
    new_draft,
    same_lists,
    to_draft,
    type DrawPreset,
    type DrawPresetDraft,
    type DrawResult,
  } from "$kit/utils/draws";
  import { empty_storage, storage_schema } from "../storage";

  const { storage, window: win } = get_app_context();
  const dialogs = $derived(kernel.service<DialogsService>("dialogs"));

  const data = storage.file("storage.json", empty_storage(), storage_schema);
  const results = storage.window<Record<string, DrawResult>>("draws_results", {}, draw_results_schema);

  let draft = $state<DrawPresetDraft | null>(null);

  const editing = $derived(draft !== null && data.value.draws.some((preset) => preset.id === draft?.id));

  $effect(() => {
    if (!draft) return;
    return win.on_back(() => {
      draft = null;
      return true;
    });
  });

  function draw(preset: DrawPreset) {
    const checked = check_preset(to_draft(preset));
    if (checked.ok) results.value = { ...results.value, [preset.id]: draw_preset(checked.value) };
  }

  function draw_all() {
    const next = { ...results.value };
    for (const preset of data.value.draws) {
      const checked = check_preset(to_draft(preset));
      if (checked.ok) next[preset.id] = draw_preset(checked.value);
    }
    results.value = next;
  }

  function forget_result(id: string) {
    results.value = Object.fromEntries(Object.entries(results.value).filter(([key]) => key !== id));
  }

  function save(preset: DrawPreset) {
    const previous = data.value.draws.find((item) => item.id === preset.id);
    if (previous) {
      data.value.draws = data.value.draws.map((item) => (item.id === preset.id ? preset : item));
      if (!same_lists(previous.lists, preset.lists)) forget_result(preset.id);
    } else {
      data.value.draws = [...data.value.draws, preset];
    }
    draft = null;
  }

  async function remove(preset: DrawPreset) {
    const confirmed = await win.confirm(`Delete “${preset.name}”?`, {
      detail: "Its lists and last draw are removed. This can't be undone.",
      confirm_label: "Delete",
      danger: true,
    });
    if (!confirmed) return;
    data.value.draws = data.value.draws.filter((item) => item.id !== preset.id);
    forget_result(preset.id);
  }

  async function open_menu(event: MouseEvent, preset: DrawPreset, index: number) {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const count = data.value.draws.length;
    const items: MenuItem[] = [
      { id: "edit", label: "Edit", icon: PencilSimpleIcon },
      ...(count > 1
        ? [
            { id: "up", label: "Move up", icon: ArrowUpIcon, disabled: index === 0 },
            { id: "down", label: "Move down", icon: ArrowDownIcon, disabled: index === count - 1 },
          ]
        : []),
      { separator: true },
      { id: "delete", label: "Delete", icon: TrashIcon, danger: true },
    ];
    const choice = await dialogs.menu(items, { anchor: { x: rect.left, y: rect.bottom + 4 } });
    if (choice === "edit") draft = to_draft(preset);
    else if (choice === "up") data.value.draws = move(data.value.draws, index, -1);
    else if (choice === "down") data.value.draws = move(data.value.draws, index, 1);
    else if (choice === "delete") remove(preset);
  }
</script>

{#if draft}
  <DrawPresetEditor bind:draft={() => draft!, (value) => (draft = value)} {editing} onsave={save} oncancel={() => (draft = null)} />
{:else if data.value.draws.length === 0}
  <Section>
    <EmptyState
      icon={TicketIcon}
      title="No presets yet"
      description="A preset draws one or more lists of different numbers at once, like a lottery ticket."
    >
      {#snippet actions()}
        <Button variant="primary" onclick={() => (draft = new_draft())}><PlusIcon weight="bold" />New preset</Button>
      {/snippet}
    </EmptyState>
  </Section>
{:else}
  <div class="flex flex-wrap items-center gap-3">
    <Button variant="primary" onclick={draw_all}><ArrowsClockwiseIcon weight="bold" />Draw all</Button>
    {#if data.value.draws.length < MAX_DRAW_PRESETS}
      <Button onclick={() => (draft = new_draft())}><PlusIcon weight="bold" />New preset</Button>
    {/if}
  </div>

  {#each data.value.draws as preset, index (preset.id)}
    {@const result = results.value[preset.id]}
    {@const checked = check_preset(to_draft(preset))}
    <Section title={preset.name}>
      {#snippet actions()}
        <CopyButton text={result ? format_draw(result) : ""} label="Copy numbers" />
        <IconButton label="More for “{preset.name}”" size="sm" onclick={(event) => open_menu(event, preset, index)}><DotsThreeIcon weight="bold" /></IconButton>
        <Button size="sm" disabled={!checked.ok} onclick={() => draw(preset)}><ArrowsClockwiseIcon weight="bold" />Draw</Button>
      {/snippet}
      {#if !checked.ok}
        <p role="alert" class="px-4 py-3 text-ui text-error">{checked.error} Edit the preset to fix it.</p>
      {/if}
      {#each preset.lists as list, list_index (list.id)}
        {@const values = result?.[list_index]}
        <div class="flex flex-col gap-2 px-4 py-3">
          <p class="font-mono text-2xs text-foreground/80 tabular-nums">{list.count} of {list.min}–{list.max}</p>
          <output aria-live="polite" class="flex max-h-60 flex-wrap gap-1.5 overflow-y-auto">
            {#if values}
              {#each values as value (value)}
                <span class="grid h-9 min-w-9 place-items-center rounded-lg bg-primary/12 px-2 font-mono text-sm font-semibold text-primary tabular-nums">{value}</span>
              {/each}
            {:else}
              <span class="flex h-9 items-center text-ui text-foreground/65">Not drawn yet</span>
            {/if}
          </output>
        </div>
      {/each}
    </Section>
  {/each}
{/if}
