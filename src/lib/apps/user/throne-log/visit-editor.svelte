<script lang="ts">
  import { Button, Input, Textarea } from "$lib/core/components/ui";
  import { cn } from "$lib/core/utils";
  import { CheckCircle, Timer, Trash } from "phosphor-svelte";
  import { LOCATION_ICONS, LOCATION_LABELS, RATING_ICONS } from "./icons";
  import { BRISTOL_TYPES, format_duration, from_datetime_local, PLACES, RATINGS, to_datetime_local, visit_error, type VisitDraft } from "./log";

  interface Props {
    draft: VisitDraft;
    mode: "new" | "saved" | "edit" | "overlong";
    ran?: number;
    profile_name: string;
    now: number;
    onsave: () => void;
    ondelete: () => void;
    oncancel: () => void;
  }

  let { draft = $bindable(), mode, ran = 0, profile_name, now, onsave, ondelete, oncancel }: Props = $props();

  let tried = $state(false);
  const error = $derived(mode === "overlong" && draft.duration === 0 ? "Enter how long it was." : visit_error(draft, now));
  const total_seconds = $derived(Math.round(draft.duration / 1000));
  const minutes = $derived(Math.floor(total_seconds / 60));
  const seconds = $derived(total_seconds % 60);
  const bristol_label = $derived(draft.bristol ? BRISTOL_TYPES[draft.bristol - 1].label : "Not set");

  function set_duration(next_minutes: number, next_seconds: number) {
    draft.duration = (Math.max(0, next_minutes || 0) * 60 + Math.max(0, next_seconds || 0)) * 1000;
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    tried = true;
    if (!error) onsave();
  }

  const overline = "text-2xs font-medium tracking-wide text-foreground/65 uppercase";
  const choice =
    "grid place-items-center rounded-md bg-foreground/6 text-ui ring-1 ring-inset ring-foreground/10 hover:bg-foreground/10 focus-visible:outline-2 focus-visible:outline-cottontail aria-pressed:bg-primary/15 aria-pressed:text-primary aria-pressed:ring-primary/50";
</script>

<form class="h-full overflow-auto" onsubmit={submit} novalidate>
  <div class="mx-auto grid max-w-lg gap-5 p-4 @md:p-6">
    {#if mode === "saved"}
      <div class="flex items-start gap-3 rounded-xl bg-success/10 p-3">
        <CheckCircle weight="fill" class="mt-0.5 size-5 shrink-0 text-success" />
        <div class="grid gap-0.5">
          <h2 class="text-sm font-semibold">Saved: {format_duration(draft.duration)}</h2>
          <p class="text-ui text-foreground/80">Add details if you like. Everything below is optional.</p>
        </div>
      </div>
    {:else if mode === "overlong"}
      <div class="flex items-start gap-3 rounded-xl bg-warning/10 p-3">
        <Timer weight="fill" class="mt-0.5 size-5 shrink-0 text-warning" />
        <div class="grid gap-0.5">
          <h2 class="text-sm font-semibold">The timer ran {format_duration(ran)}. How long was it?</h2>
          <p class="text-ui text-foreground/80">Enter the duration and Save to end the timer. Cancel leaves it running.</p>
        </div>
      </div>
    {:else}
      <div class="grid gap-0.5">
        <h2 class="text-lg font-semibold">{mode === "new" ? "Add past visit" : "Edit visit"}</h2>
        <p class="text-ui text-foreground/65">{profile_name}</p>
      </div>
    {/if}

    <div class="grid gap-3 @sm:grid-cols-[1fr_auto]">
      <label class="grid gap-1.5">
        <span class={overline}>Started</span>
        <Input
          type="datetime-local"
          class="font-mono"
          value={Number.isFinite(draft.start) ? to_datetime_local(draft.start) : ""}
          max={to_datetime_local(now)}
          onchange={(event) => (draft.start = from_datetime_local(event.currentTarget.value))}
        />
      </label>
      <fieldset class="grid gap-1.5">
        <legend class={cn(overline, "mb-1.5")}>Duration</legend>
        <div class="flex items-center gap-1.5">
          <Input type="number" min={0} max={240} inputmode="numeric" class="w-16 font-mono" aria-label="Minutes" autofocus={mode === "overlong"} value={minutes} oninput={(event) => set_duration(event.currentTarget.valueAsNumber, seconds)} />
          <span class="text-ui text-foreground/65">min</span>
          <Input type="number" min={0} max={59} inputmode="numeric" class="w-16 font-mono" aria-label="Seconds" value={seconds} oninput={(event) => set_duration(minutes, event.currentTarget.valueAsNumber)} />
          <span class="text-ui text-foreground/65">s</span>
        </div>
      </fieldset>
    </div>

    <fieldset class="grid gap-1.5">
      <legend class={cn(overline, "mb-1.5")}>Bristol type <span class="normal-case">· {bristol_label}</span></legend>
      <div class="grid grid-cols-7 gap-1">
        {#each BRISTOL_TYPES as entry (entry.type)}
          <button
            type="button"
            class={cn(choice, "h-10 font-mono pointer-coarse:h-12")}
            aria-pressed={draft.bristol === entry.type}
            title="Type {entry.type}: {entry.label}"
            aria-label="Type {entry.type}: {entry.label}"
            onclick={() => (draft.bristol = draft.bristol === entry.type ? null : entry.type)}
          >
            {entry.type}
          </button>
        {/each}
      </div>
    </fieldset>

    <fieldset class="grid gap-1.5">
      <legend class={cn(overline, "mb-1.5")}>How it went <span class="normal-case">· {draft.rating ? RATINGS[draft.rating - 1].label : "Not set"}</span></legend>
      <div class="grid grid-cols-5 gap-1">
        {#each RATINGS as rating (rating.value)}
          {@const Icon = RATING_ICONS[rating.value]}
          <button
            type="button"
            class={cn(choice, "h-10 pointer-coarse:h-12")}
            aria-pressed={draft.rating === rating.value}
            title={rating.label}
            aria-label={rating.label}
            onclick={() => (draft.rating = draft.rating === rating.value ? null : rating.value)}
          >
            <Icon class="size-5" weight={draft.rating === rating.value ? "fill" : "regular"} />
          </button>
        {/each}
      </div>
    </fieldset>

    <fieldset class="grid gap-1.5">
      <legend class={cn(overline, "mb-1.5")}>Where</legend>
      <div class="grid grid-cols-3 gap-1">
        {#each PLACES as location (location)}
          {@const Icon = LOCATION_ICONS[location]}
          <button
            type="button"
            class={cn(choice, "flex h-10 gap-1.5 pointer-coarse:h-12")}
            aria-pressed={draft.location === location}
            onclick={() => (draft.location = draft.location === location ? null : location)}
          >
            <Icon class="size-4" />{LOCATION_LABELS[location]}
          </button>
        {/each}
      </div>
    </fieldset>

    <label class="grid gap-1.5">
      <span class={overline}>Note</span>
      <Textarea bind:value={draft.note} placeholder="Anything worth remembering" rows={2} maxlength={500} />
    </label>

    {#if tried && error}
      <p class="text-ui text-error" role="alert">{error}</p>
    {/if}

    <div class="flex flex-wrap items-center gap-2">
      {#if mode === "saved" || mode === "edit"}
        <Button variant="quiet" onclick={ondelete}><Trash />Delete</Button>
      {/if}
      <span class="flex-1"></span>
      <Button variant="quiet" onclick={oncancel}>{mode === "saved" ? "Skip" : "Cancel"}</Button>
      <Button variant="primary" type="submit">Save</Button>
    </div>
  </div>
</form>
