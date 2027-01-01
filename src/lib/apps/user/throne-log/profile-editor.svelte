<script lang="ts">
  import { Button, Input } from "$lib/core/components/ui";
  import { cn } from "$lib/core/utils";
  import { Trash } from "phosphor-svelte";
  import { BadgePicker, TINT } from "$kit/components/badge-picker";
  import { DEFAULT_EMOJI, type ProfileDraft } from "./log";

  interface Props {
    draft: ProfileDraft;
    is_new: boolean;
    can_cancel: boolean;
    onsave: () => void;
    ondelete: () => void;
    oncancel: () => void;
  }

  let { draft = $bindable(), is_new, can_cancel, onsave, ondelete, oncancel }: Props = $props();

  const EMOJIS = ["🙂", "👩", "👨", "👧", "👦", "👶", "🧓", "🐶", "🐱", "🐰", "🐹", "🐴"];

  let tried = $state(false);
  const missing = $derived(!draft.name.trim());

  function submit(event: SubmitEvent) {
    event.preventDefault();
    tried = true;
    if (!missing) onsave();
  }

  const overline = "text-2xs font-medium tracking-wide text-foreground/65 uppercase";
</script>

<form class="h-full overflow-auto" onsubmit={submit} novalidate>
  <div class="mx-auto grid max-w-lg gap-5 p-4 @md:p-6">
    <div class="flex items-center gap-3">
      <span class={cn("grid size-12 shrink-0 place-items-center rounded-full text-2xl", TINT[draft.color])} aria-hidden="true">{draft.emoji.trim() || DEFAULT_EMOJI}</span>
      <h2 class="text-lg font-semibold">{is_new ? "New profile" : "Edit profile"}</h2>
    </div>

    <label class="grid gap-1.5">
      <span class={overline}>Name</span>
      <Input bind:value={draft.name} placeholder="Like Me, Mia or Rex" maxlength={40} autofocus={is_new} />
      {#if tried && missing}<span class="text-2xs text-error" role="alert">Give the profile a name.</span>{/if}
    </label>

    <BadgePicker bind:emoji={draft.emoji} bind:color={draft.color} emojis={EMOJIS} fallback={DEFAULT_EMOJI} />

    <div class="flex flex-wrap items-center gap-2">
      {#if !is_new}
        <Button variant="quiet" onclick={ondelete}><Trash />Delete profile</Button>
      {/if}
      <span class="flex-1"></span>
      {#if can_cancel}<Button variant="quiet" onclick={oncancel}>Cancel</Button>{/if}
      <Button variant="primary" type="submit">{is_new ? "Add profile" : "Save"}</Button>
    </div>
  </div>
</form>
