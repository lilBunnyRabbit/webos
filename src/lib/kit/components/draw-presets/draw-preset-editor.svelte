<script lang="ts">
  import { Button, IconButton, Input, Section, SettingRow } from "$lib/core/components/ui";
  import { ArrowDown as ArrowDownIcon, ArrowUp as ArrowUpIcon, Plus as PlusIcon, Trash as TrashIcon } from "phosphor-svelte";
  import { MAX_DRAW_LISTS, MAX_PRESET_NAME, as_number, check_preset, move, new_list, type DrawPreset, type DrawPresetDraft } from "$kit/utils/draws";

  interface Props {
    draft: DrawPresetDraft;
    editing: boolean;
    noun?: string;
    placeholder?: string;
    onsave: (preset: DrawPreset) => void;
    oncancel: () => void;
  }

  let { draft = $bindable(), editing, noun = "preset", placeholder = "Lottery", onsave, oncancel }: Props = $props();

  let name_input = $state<HTMLInputElement | null>(null);

  const checked = $derived(check_preset(draft, noun));
  const error = $derived(checked.ok ? null : checked.error);
  const title = $derived(noun.charAt(0).toUpperCase() + noun.slice(1));

  $effect(() => {
    name_input?.focus();
  });

  function save() {
    if (checked.ok) onsave(checked.value);
  }
</script>

<Section title={editing ? `Edit ${noun}` : `New ${noun}`}>
  <SettingRow label="Name" description="Up to {MAX_PRESET_NAME} characters.">
    {#snippet children({ id, describedby })}
      <Input
        {id}
        aria-describedby={describedby}
        size="sm"
        class="w-full @md:w-56"
        maxlength={MAX_PRESET_NAME}
        autocomplete="off"
        {placeholder}
        bind:element={name_input}
        bind:value={() => draft.name, (name) => (draft.name = String(name ?? ""))}
      />
    {/snippet}
  </SettingRow>
</Section>

<Section title="Lists" description="Each list draws different numbers from its own range.">
  {#snippet actions()}
    {#if draft.lists.length < MAX_DRAW_LISTS}
      <Button size="sm" variant="quiet" onclick={() => draft.lists.push(new_list())}><PlusIcon weight="bold" />Add list</Button>
    {/if}
  {/snippet}
  {#each draft.lists as list, index (list.id)}
    <div role="group" aria-label="List {index + 1}" class="flex flex-col gap-2 px-4 py-3">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-2xs font-medium tracking-wide text-foreground/65 uppercase">List {index + 1}</h3>
        <div class="flex items-center gap-0.5">
          <IconButton label="Move list up" size="sm" disabled={index === 0} onclick={() => (draft.lists = move(draft.lists, index, -1))}>
            <ArrowUpIcon weight="bold" />
          </IconButton>
          <IconButton label="Move list down" size="sm" disabled={index === draft.lists.length - 1} onclick={() => (draft.lists = move(draft.lists, index, 1))}>
            <ArrowDownIcon weight="bold" />
          </IconButton>
          {#if draft.lists.length > 1}
            <IconButton label="Remove list" size="sm" onclick={() => draft.lists.splice(index, 1)}><TrashIcon weight="bold" /></IconButton>
          {/if}
        </div>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <label class="flex min-w-0 flex-col gap-1 text-2xs text-foreground/80">
          Minimum
          <Input type="number" step="1" size="sm" bind:value={() => list.min, (value) => (list.min = as_number(value))} />
        </label>
        <label class="flex min-w-0 flex-col gap-1 text-2xs text-foreground/80">
          Maximum
          <Input type="number" step="1" size="sm" bind:value={() => list.max, (value) => (list.max = as_number(value))} />
        </label>
        <label class="flex min-w-0 flex-col gap-1 text-2xs text-foreground/80">
          How many
          <Input type="number" min="1" step="1" size="sm" bind:value={() => list.count, (value) => (list.count = as_number(value))} />
        </label>
      </div>
    </div>
  {/each}
</Section>

<div class="flex flex-wrap items-center gap-3">
  <Button variant="primary" disabled={error !== null} onclick={save}>{editing ? `Save ${noun}` : `Create ${noun}`}</Button>
  <Button variant="quiet" onclick={oncancel}>Cancel</Button>
  {#if error}<p role="alert" class="text-ui text-error">{error}</p>{/if}
</div>
