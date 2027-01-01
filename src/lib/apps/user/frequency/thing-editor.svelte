<script lang="ts">
  import { Button, Input } from "$lib/core/components/ui";
  import { cn } from "$lib/core/utils";
  import { Trash } from "phosphor-svelte";
  import { BadgePicker, TINT } from "$kit/components/badge-picker";
  import { DEFAULT_EMOJI, type ThingDraft } from "./log";

  interface Props {
    draft: ThingDraft;
    is_new: boolean;
    onsave: () => void;
    ondelete: () => void;
    oncancel: () => void;
  }

  let { draft = $bindable(), is_new, onsave, ondelete, oncancel }: Props = $props();

  const EMOJIS = ["✅", "🍽️", "☕", "💧", "🍫", "🍷", "💊", "🤕", "😴", "🏃", "🚶", "🧘", "📱", "📖", "🚬"];

  let tried = $state(false);
  const missing = $derived(!draft.name.trim());

  function submit(event: SubmitEvent) {
    event.preventDefault();
    tried = true;
    if (!missing) onsave();
  }

  const overline = "text-2xs font-medium tracking-wide text-foreground/65 uppercase";
</script>

<form class="mx-auto grid max-w-lg gap-6 p-4 @md:p-6" onsubmit={submit} novalidate>
  <div class="flex items-center gap-3">
    <span class={cn("grid size-12 shrink-0 place-items-center rounded-full text-2xl", TINT[draft.color])} aria-hidden="true">{draft.emoji.trim() || DEFAULT_EMOJI}</span>
    <h2 class="text-lg font-semibold">{is_new ? "New thing" : "Edit thing"}</h2>
  </div>

  <label class="grid gap-1.5">
    <span class={overline}>Name</span>
    <Input bind:value={draft.name} placeholder="Like Meal, Coffee or Headache" maxlength={40} autofocus={is_new} />
    {#if tried && missing}<span class="text-2xs text-error" role="alert">Give it a name.</span>{/if}
  </label>

  <BadgePicker bind:emoji={draft.emoji} bind:color={draft.color} emojis={EMOJIS} fallback={DEFAULT_EMOJI} />

  <div class="flex flex-wrap items-center gap-2">
    {#if !is_new}<Button variant="quiet" onclick={ondelete}><Trash />Delete</Button>{/if}
    <span class="flex-1"></span>
    <Button variant="quiet" onclick={oncancel}>Cancel</Button>
    <Button variant="primary" type="submit">{is_new ? "Add" : "Save"}</Button>
  </div>
</form>
