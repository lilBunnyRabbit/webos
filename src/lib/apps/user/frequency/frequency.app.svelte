<script lang="ts">
  import kernel, { NotificationType, type NotificationsService } from "$lib/core/api";
  import { Button, EmptyState, IconButton, Segmented, Spinner, StatusBar, Toolbar } from "$lib/core/components/ui";
  import { app_data_path, get_app_context } from "$lib/core/contexts/app";
  import { Ticker } from "$lib/core/utils/ticker.svelte";
  import { ArrowCounterClockwise, CaretLeft, NotePencil, PencilSimple, Plus, Warning } from "phosphor-svelte";
  import { z } from "zod";
  import { clock_time, next_color } from "../throne-log/log";
  import EntryEditor from "./entry-editor.svelte";
  import AppIcon from "./icon.svelte";
  import HomeView from "./home-view.svelte";
  import {
    add_thing,
    DEFAULT_EMOJI,
    EMPTY_FILE,
    entries_by_thing,
    has_thing,
    LOG_FILE,
    LogFileSchema,
    plain_log,
    remove_entry,
    remove_thing,
    save_entry,
    tracked_days,
    update_thing,
    type Entry,
    type Thing,
    type ThingDraft,
  } from "./log";
  import PatternsView from "./patterns-view.svelte";
  import ThingEditor from "./thing-editor.svelte";
  import ThingView from "./thing-view.svelte";

  interface ThingEditing {
    kind: "thing";
    id: string | null;
    draft: ThingDraft;
  }

  interface EntryEditing {
    kind: "entry";
    is_new: boolean;
    focus_note: boolean;
    /** Kept here, so the form stays whole if the thing is deleted in another window. */
    thing: Thing;
    draft: Entry;
  }

  interface Undoable {
    kind: "logged" | "deleted";
    entry: Entry;
    name: string;
  }

  const View = { LOG: "log", PATTERNS: "patterns" } as const;
  type View = (typeof View)[keyof typeof View];
  const VIEWS = [
    { value: View.LOG, label: "Log" },
    { value: View.PATTERNS, label: "Patterns" },
  ];

  const UNDO_MS = 10_000;

  const { app_id, window: win, storage } = get_app_context();
  const notifications = $derived(kernel.service<NotificationsService>("notifications"));

  const file = storage.file(LOG_FILE, EMPTY_FILE, LogFileSchema);
  const view = storage.window<View>("view", View.LOG, z.enum(View));
  const opened = storage.window<string | null>("thing", null, z.string().nullable());

  let editing = $state<ThingEditing | EntryEditing | null>(null);
  let undoable = $state.raw<Undoable | null>(null);

  const clock = new Ticker(() => win.is_visible, 60_000);

  const log = $derived(plain_log(file.value));
  const by_thing = $derived(entries_by_thing(log));
  const tracked = $derived(tracked_days(by_thing));
  const selected = $derived(view.value === View.LOG ? (log.things.find((thing) => thing.id === opened.value) ?? null) : null);

  $effect(() => {
    if (!undoable) return;
    const timer = setTimeout(() => (undoable = null), UNDO_MS);
    return () => clearTimeout(timer);
  });

  function refuse(name: string) {
    notifications.notify(app_id, { type: NotificationType.ERROR, title: `Couldn't save “${name}”`, message: "It was deleted in another window." });
  }

  function log_now(thing: Thing) {
    if (!has_thing(file.value, thing.id)) return refuse(thing.name);
    const entry: Entry = { id: crypto.randomUUID(), thing: thing.id, at: Date.now(), note: "" };
    file.value = save_entry(file.value, entry);
    undoable = { kind: "logged", entry, name: thing.name };
  }

  function undo({ kind, entry, name }: Undoable) {
    undoable = null;
    if (kind === "logged") file.value = remove_entry(file.value, entry.id);
    else if (has_thing(file.value, entry.thing)) file.value = save_entry(file.value, entry);
    else refuse(name);
  }

  function add_past(thing: Thing) {
    undoable = null;
    editing = { kind: "entry", is_new: true, focus_note: false, thing, draft: { id: crypto.randomUUID(), thing: thing.id, at: Date.now(), note: "" } };
  }

  function edit_entry(id: string, focus_note = false) {
    undoable = null;
    const entry = log.entries.find((each) => each.id === id);
    const thing = log.things.find((each) => each.id === entry?.thing);
    if (entry && thing) editing = { kind: "entry", is_new: false, focus_note, thing, draft: { ...entry } };
  }

  function save_editing_entry({ thing, draft }: EntryEditing) {
    if (has_thing(file.value, thing.id)) file.value = save_entry(file.value, $state.snapshot(draft));
    else refuse(thing.name);
    editing = null;
  }

  function delete_entry({ thing, draft }: EntryEditing) {
    const entry = log.entries.find((each) => each.id === draft.id);
    editing = null;
    if (!entry) return;
    file.value = remove_entry(file.value, entry.id);
    undoable = { kind: "deleted", entry, name: thing.name };
  }

  function new_thing() {
    editing = { kind: "thing", id: null, draft: { name: "", emoji: DEFAULT_EMOJI, color: next_color(log.things) } };
  }

  function edit_thing({ id, name, emoji, color }: Thing) {
    editing = { kind: "thing", id, draft: { name, emoji, color } };
  }

  function save_thing({ id, draft }: ThingEditing) {
    if (!id) file.value = add_thing(file.value, draft, crypto.randomUUID(), Date.now());
    else if (has_thing(file.value, id)) file.value = update_thing(file.value, id, draft);
    else refuse(draft.name);
    editing = null;
  }

  async function delete_thing(id: string) {
    const thing = log.things.find((each) => each.id === id);
    if (!thing) {
      editing = null;
      return;
    }
    const count = by_thing.get(id)?.length ?? 0;
    const ok = await win.confirm(`Delete “${thing.name}”?`, {
      detail: count ? `It and its ${count} ${count === 1 ? "entry" : "entries"} are deleted.` : "It has no entries.",
      confirm_label: "Delete",
      danger: true,
    });
    if (!ok) return;
    file.value = remove_thing(file.value, id);
    if (undoable?.entry.thing === id) undoable = null;
    if (opened.value === id) opened.value = null;
    editing = null;
  }

  function back(): boolean {
    if (editing) editing = null;
    else if (selected) opened.value = null;
    else if (view.value === View.PATTERNS) view.value = View.LOG;
    else return false;
    return true;
  }

  $effect(() => win.on_back(back));
  $effect(() => win.set_title(selected?.name ?? null));
</script>

<div class="@container grid h-full grid-rows-[auto_1fr_auto]">
  <Toolbar class="flex-nowrap">
    {#if editing || selected}
      <Button variant="quiet" size="sm" onclick={back}><CaretLeft weight="bold" />Back</Button>
      <span class="min-w-0 flex-1 truncate text-center text-ui font-medium">{editing ? "" : selected?.name}</span>
      {#if selected && !editing}
        {@const thing = selected}
        <Button variant="quiet" size="sm" onclick={() => edit_thing(thing)}><PencilSimple weight="bold" />Edit</Button>
      {/if}
    {:else}
      <Segmented bind:value={view.value} options={VIEWS} label="View" size="sm" />
      <span class="flex-1"></span>
      <IconButton label="New thing" size="sm" onclick={new_thing}><Plus weight="bold" /></IconButton>
    {/if}
  </Toolbar>

  <div class="relative flex min-h-0 flex-col">
    {#if file.error}
      <div class="flex items-center gap-2 border-b border-foreground/8 bg-warning/10 px-3 py-2 text-ui">
        <Warning weight="fill" class="size-4 shrink-0 text-warning" />
        <span class="min-w-0 flex-1">Your log couldn't be read. The next change replaces it.</span>
      </div>
    {/if}

    <div class="relative min-h-0 flex-1">
      <!-- Stays laid out under an open form, so Back returns to the same spot in the history. -->
      {#key `${view.value}:${selected?.id}`}
        <div class={["h-full overflow-auto", editing && "invisible"]}>
          {#if !file.ready}
            <div class="grid h-full place-items-center"><Spinner label="Loading the log" /></div>
          {:else if log.things.length === 0}
            <EmptyState
              icon={AppIcon}
              title="What do you want to count?"
              description="Add a thing, like meals, coffee or headaches, and tap it each time it happens. After two weeks you'll see what goes together."
            >
              {#snippet actions()}<Button variant="primary" onclick={new_thing}><Plus weight="bold" />Add a thing</Button>{/snippet}
            </EmptyState>
          {:else if view.value === View.PATTERNS}
            <PatternsView things={log.things} entries={log.entries} {by_thing} {tracked} now={clock.now} />
          {:else if selected}
            {@const thing = selected}
            <ThingView
              {thing}
              entries={by_thing.get(thing.id) ?? []}
              {tracked}
              now={clock.now}
              onlog={() => log_now(thing)}
              onadd={() => add_past(thing)}
              onedit={(entry) => edit_entry(entry.id)}
            />
          {:else}
            <HomeView things={log.things} {by_thing} now={clock.now} onlog={log_now} onopen={(thing) => (opened.value = thing.id)} onadd={new_thing} />
          {/if}
        </div>
      {/key}

      {#if editing}
        <div class="absolute inset-0 overflow-auto">
          {#if editing.kind === "thing"}
            {@const edit = editing}
            <ThingEditor bind:draft={edit.draft} is_new={edit.id === null} onsave={() => save_thing(edit)} ondelete={() => edit.id && delete_thing(edit.id)} oncancel={back} />
          {:else}
            {@const edit = editing}
            <EntryEditor
              bind:draft={edit.draft}
              thing={edit.thing}
              is_new={edit.is_new}
              focus_note={edit.focus_note}
              now={clock.now}
              onsave={() => save_editing_entry(edit)}
              ondelete={() => delete_entry(edit)}
              oncancel={back}
            />
          {/if}
        </div>
      {/if}
    </div>

    <div class="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center" role="status">
      {#if undoable && !editing && view.value === View.LOG}
        {@const last = undoable}
        <div class="pointer-events-auto flex w-full max-w-md items-center gap-1 rounded-xl bg-background-lightest py-1.5 pr-1.5 pl-4 shadow-popover ring-1 ring-foreground/10">
          <span class="grid min-w-0 flex-1">
            <span class="truncate text-ui font-medium">{last.name}</span>
            <span class="text-2xs text-foreground/80">{last.kind === "logged" ? "Logged at" : "Deleted"} {clock_time(last.entry.at)}</span>
          </span>
          {#if last.kind === "logged"}
            <Button variant="quiet" class="pointer-coarse:h-11" onclick={() => edit_entry(last.entry.id, true)}><NotePencil />Note</Button>
          {/if}
          <Button variant="quiet" class="pointer-coarse:h-11" onclick={() => undo(last)}><ArrowCounterClockwise weight="bold" />Undo</Button>
        </div>
      {/if}
    </div>
  </div>

  <StatusBar>
    <span>{log.things.length} {log.things.length === 1 ? "thing" : "things"}</span>
    <span>{log.entries.length} {log.entries.length === 1 ? "entry" : "entries"}</span>
    <span class="hidden @md:inline">{app_data_path(app_id, LOG_FILE)}</span>
  </StatusBar>
</div>
