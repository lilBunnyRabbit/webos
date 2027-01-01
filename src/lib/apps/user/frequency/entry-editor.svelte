<script lang="ts">
  import { Button, Input, Textarea } from "$lib/core/components/ui";
  import { cn } from "$lib/core/utils";
  import { Trash } from "phosphor-svelte";
  import { TINT } from "$kit/components/badge-picker";
  import { from_datetime_local, to_datetime_local } from "../throne-log/log";
  import { entry_error, type EntryDraft, type Thing } from "./log";

  interface Props {
    draft: EntryDraft;
    thing: Thing;
    is_new: boolean;
    focus_note: boolean;
    now: number;
    onsave: () => void;
    ondelete: () => void;
    oncancel: () => void;
  }

  let { draft = $bindable(), thing, is_new, focus_note, now, onsave, ondelete, oncancel }: Props = $props();

  let error = $state<string | null>(null);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    // Not `now`: it ticks once a minute, and an entry made since then isn't in the future.
    error = entry_error(draft, Date.now());
    if (!error) onsave();
  }

  const overline = "text-2xs font-medium tracking-wide text-foreground/65 uppercase";
</script>

<form class="mx-auto grid max-w-lg gap-6 p-4 @md:p-6" onsubmit={submit} novalidate>
  <div class="flex items-center gap-3">
    <span class={cn("grid size-12 shrink-0 place-items-center rounded-full text-2xl", TINT[thing.color])} aria-hidden="true">{thing.emoji}</span>
    <div class="grid min-w-0">
      <h2 class="text-lg font-semibold">{is_new ? "Add past entry" : "Edit entry"}</h2>
      <p class="truncate text-ui text-foreground/65">{thing.name}</p>
    </div>
  </div>

  <label class="grid gap-1.5">
    <span class={overline}>When</span>
    <Input
      type="datetime-local"
      class="font-mono"
      value={Number.isFinite(draft.at) ? to_datetime_local(draft.at) : ""}
      max={to_datetime_local(now)}
      onchange={(event) => {
        draft.at = from_datetime_local(event.currentTarget.value);
        error = null;
      }}
    />
    {#if error}<span class="text-2xs text-error" role="alert">{error}</span>{/if}
  </label>

  <label class="grid gap-1.5">
    <span class={overline}>Note <span class="tracking-normal normal-case">(optional)</span></span>
    <Textarea bind:value={draft.note} placeholder="Anything worth remembering" rows={3} maxlength={500} autofocus={focus_note} />
  </label>

  <div class="flex flex-wrap items-center gap-2">
    {#if !is_new}<Button variant="quiet" onclick={ondelete}><Trash />Delete</Button>{/if}
    <span class="flex-1"></span>
    <Button variant="quiet" onclick={oncancel}>Cancel</Button>
    <Button variant="primary" type="submit">{is_new ? "Add" : "Save"}</Button>
  </div>
</form>
