<script lang="ts">
  import { Button, Input } from "$lib/core/components/ui";
  import { cn } from "$lib/core/utils";
  import { Check, Trash } from "phosphor-svelte";
  import { COLOR_NAMES, SWATCH, TINT } from "../throne-log/colors";
  import { PROFILE_COLORS } from "../throne-log/log";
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

  <fieldset>
    <legend class={cn(overline, "mb-3")}>Emoji</legend>
    <div class="flex flex-wrap gap-1">
      {#each EMOJIS as emoji (emoji)}
        <button
          type="button"
          class="grid size-10 place-items-center rounded-md text-xl hover:bg-foreground/8 focus-visible:outline-2 focus-visible:outline-cottontail aria-pressed:bg-primary/15 aria-pressed:ring-1 aria-pressed:ring-primary/50 pointer-coarse:size-11"
          aria-pressed={draft.emoji === emoji}
          aria-label={emoji}
          onclick={() => (draft.emoji = emoji)}
        >
          {emoji}
        </button>
      {/each}
      <Input
        value={EMOJIS.includes(draft.emoji) ? "" : draft.emoji}
        oninput={(event) => (draft.emoji = event.currentTarget.value.trim() || DEFAULT_EMOJI)}
        aria-label="Any emoji"
        placeholder="Other"
        maxlength={8}
        class="w-20 self-center text-center"
      />
    </div>
  </fieldset>

  <fieldset>
    <legend class={cn(overline, "mb-3")}>Colour</legend>
    <div class="flex flex-wrap gap-2">
      {#each PROFILE_COLORS as color (color)}
        <button
          type="button"
          class={cn(
            "grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-background hover:opacity-85 focus-visible:outline-2 focus-visible:outline-cottontail pointer-coarse:size-10",
            SWATCH[color],
            draft.color === color && "ring-2 ring-foreground"
          )}
          aria-label={COLOR_NAMES[color]}
          title={COLOR_NAMES[color]}
          aria-pressed={draft.color === color}
          onclick={() => (draft.color = color)}
        >
          {#if draft.color === color}<Check weight="bold" class="size-4 text-background" />{/if}
        </button>
      {/each}
    </div>
  </fieldset>

  <div class="flex flex-wrap items-center gap-2">
    {#if !is_new}<Button variant="quiet" onclick={ondelete}><Trash />Delete</Button>{/if}
    <span class="flex-1"></span>
    <Button variant="quiet" onclick={oncancel}>Cancel</Button>
    <Button variant="primary" type="submit">{is_new ? "Add" : "Save"}</Button>
  </div>
</form>
