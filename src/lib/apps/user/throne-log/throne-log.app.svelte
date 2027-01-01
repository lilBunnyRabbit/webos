<script lang="ts">
  import kernel, { NotificationType, Platform, type DesktopItem, type DesktopService, type DialogsService, type NotificationsService } from "$lib/core/api";
  import { Button, EmptyState, IconButton, Spinner, StatusBar, Toolbar } from "$lib/core/components/ui";
  import { app_data_path, get_app_context } from "$lib/core/contexts/app";
  import { cn } from "$lib/core/utils";
  import { Ticker } from "$lib/core/utils/ticker.svelte";
  import { DotsThree, PencilSimple, Plus, Sticker, Toilet, Trash, UsersThree, Warning } from "phosphor-svelte";
  import { untrack } from "svelte";
  import { z } from "zod";
  import { SWATCH } from "$kit/components/badge-picker";
  import CompareView from "./compare-view.svelte";
  import {
    add_profile,
    add_visit,
    finish_timer,
    has_profile,
    is_overlong,
    cancel_timer,
    EMPTY_FILE,
    LOG_FILE,
    LogFileSchema,
    next_color,
    remove_profile,
    remove_visit,
    running_of,
    start_timer,
    stop_timer,
    update_profile,
    update_visit,
    visits_of,
    DEFAULT_EMOJI,
    type Profile,
    type ProfileDraft,
    type Visit,
    type VisitDraft,
  } from "./log";
  import ProfileEditor from "./profile-editor.svelte";
  import ProfileView from "./profile-view.svelte";
  import VisitEditor from "./visit-editor.svelte";

  interface ProfileEditing {
    kind: "profile";
    id: string | null;
    draft: ProfileDraft;
  }

  interface VisitEditing {
    kind: "visit";
    id: string | null;
    profile: string;
    mode: "new" | "saved" | "edit" | "overlong";
    ran: number;
    draft: VisitDraft;
  }

  type Editing = ProfileEditing | VisitEditing;

  const ALL = "all";
  const EMPTY_DRAFT: VisitDraft = { start: 0, duration: 0, bristol: null, rating: null, location: null, note: "" };

  const { profile: initial_profile, finish }: { profile?: string; finish?: boolean } = $props();

  const { app_id, window: win, storage } = get_app_context();
  const notifications = $derived(kernel.service<NotificationsService>("notifications"));
  const desktop = $derived(kernel.service<DesktopService>("desktop"));
  const dialogs = $derived(kernel.service<DialogsService>("dialogs"));

  const file = storage.file(LOG_FILE, EMPTY_FILE, LogFileSchema);
  const selected_id = storage.window<string | null>("profile", untrack(() => initial_profile ?? null), z.string().nullable());

  let editing = $state<Editing | null>(null);

  const profiles = $derived(file.value.profiles);
  const comparing = $derived(selected_id.value === ALL && profiles.length > 1);
  const selected = $derived(comparing ? null : (profiles.find((profile) => profile.id === selected_id.value) ?? profiles[0] ?? null));
  const any_running = $derived(file.value.running.length > 0);

  const clock = new Ticker(
    () => win.is_visible,
    () => (any_running ? 1000 : 60_000)
  );

  const can_pin = kernel.platform !== Platform.MOBILE;

  function report(error: unknown, title: string) {
    notifications.notify(app_id, { type: NotificationType.ERROR, title, message: String(error) });
  }

  function start(profile: Profile) {
    file.value = start_timer(file.value, profile.id, Date.now());
  }

  function stop(profile: Profile) {
    const now = Date.now();
    const timer = running_of(file.value, profile.id);
    if (!timer) return;
    if (is_overlong(timer, now)) {
      selected_id.value = profile.id;
      editing = { kind: "visit", id: null, profile: profile.id, mode: "overlong", ran: now - timer.start, draft: { ...EMPTY_DRAFT, start: timer.start, duration: 0 } };
      return;
    }
    const { file: next, visit } = stop_timer(file.value, profile.id, now, crypto.randomUUID());
    if (!visit) return;
    file.value = next;
    if (!comparing) editing = { kind: "visit", id: visit.id, profile: profile.id, mode: "saved", ran: 0, draft: draft_of(visit) };
    else notifications.notify(app_id, { type: NotificationType.INFO, title: `Saved for ${profile.name}`, message: "Open the profile to add details." });
  }

  async function cancel(profile: Profile) {
    const timer = running_of(file.value, profile.id);
    if (!timer) return;
    if (Date.now() - timer.start > 60_000) {
      const ok = await win.confirm("Cancel the timer?", { detail: "Nothing is saved for this visit.", confirm_label: "Cancel timer", danger: true });
      if (!ok) return;
    }
    file.value = cancel_timer(file.value, profile.id);
  }

  function draft_of(visit: Visit): VisitDraft {
    const { start, duration, bristol, rating, location, note } = visit;
    return { start, duration, bristol, rating, location, note };
  }

  function add_past(profile: Profile) {
    const now = Date.now();
    editing = { kind: "visit", id: null, profile: profile.id, mode: "new", ran: 0, draft: { ...EMPTY_DRAFT, start: now - 10 * 60_000, duration: 5 * 60_000 } };
  }

  function save_visit(edit: VisitEditing) {
    if (!edit.id && !has_profile(file.value, edit.profile)) {
      notifications.notify(app_id, { type: NotificationType.ERROR, title: "Couldn't save the visit", message: "Its profile was deleted." });
      editing = null;
      return;
    }
    const id = crypto.randomUUID();
    if (edit.id) file.value = update_visit(file.value, edit.id, edit.draft);
    else if (edit.mode === "overlong") file.value = finish_timer(file.value, edit.profile, edit.draft, id);
    else file.value = add_visit(file.value, edit.profile, edit.draft, id);
    editing = null;
  }

  let finish_handled = false;
  $effect(() => {
    if (!file.ready || finish_handled) return;
    finish_handled = true;
    const profile = untrack(() => (finish && initial_profile ? profiles.find((p) => p.id === initial_profile) : undefined));
    if (profile) untrack(() => stop(profile));
  });

  async function delete_visit(edit: VisitEditing) {
    if (!edit.id) return;
    const ok = await win.confirm("Delete this visit?", { detail: "It's removed from the log and the dashboard.", confirm_label: "Delete", danger: true });
    if (!ok) return;
    file.value = remove_visit(file.value, edit.id);
    editing = null;
  }

  function new_profile() {
    editing = { kind: "profile", id: null, draft: { name: "", emoji: DEFAULT_EMOJI, color: next_color(profiles) } };
  }

  function edit_profile(profile: Profile) {
    editing = { kind: "profile", id: profile.id, draft: { name: profile.name, emoji: profile.emoji, color: profile.color } };
  }

  function save_profile(edit: ProfileEditing) {
    if (edit.id) {
      file.value = update_profile(file.value, edit.id, edit.draft);
    } else {
      const id = crypto.randomUUID();
      file.value = add_profile(file.value, edit.draft, id);
      selected_id.value = id;
    }
    editing = null;
  }

  async function delete_profile(profile: Profile) {
    const count = visits_of(file.value, profile.id).length;
    const ok = await win.confirm(`Delete “${profile.name}”?`, {
      detail: count ? `The profile and its ${count} ${count === 1 ? "visit are" : "visits are"} deleted.` : "The profile is deleted.",
      confirm_label: "Delete",
      danger: true,
    });
    if (!ok) return;
    file.value = remove_profile(file.value, profile.id);
    editing = null;
    if (selected_id.value === profile.id) selected_id.value = null;
    const widget = widget_for(profile.id);
    if (widget) await desktop.remove_item(widget.name).catch(() => {});
  }

  function widget_for(id: string) {
    return desktop
      .items()
      .find((item): item is Extract<DesktopItem, { kind: "widget" }> => item.kind === "widget" && item.app_id === app_id && item.props?.profile === id);
  }

  async function toggle_widget(profile: Profile) {
    const existing = widget_for(profile.id);
    try {
      if (existing) {
        await desktop.remove_item(existing.name);
        notifications.notify(app_id, { type: NotificationType.INFO, title: "Removed from the desktop", message: existing.label });
        return;
      }
      await desktop.pin_widget(app_id, { label: `${profile.name} on the throne`, props: { profile: profile.id } });
      notifications.notify(app_id, { type: NotificationType.INFO, title: "Added to the desktop", message: "Start and stop the timer right there." });
    } catch (reason) {
      report(reason, "Couldn't change the desktop");
    }
  }

  function anchor_of(event: MouseEvent) {
    if (event.clientX || event.clientY) return { x: event.clientX, y: event.clientY };
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: rect.left, y: rect.bottom };
  }

  async function profile_menu(profile: Profile, anchor: { x: number; y: number }) {
    const choice = await dialogs.menu(
      [
        { id: "edit", label: "Edit profile", icon: PencilSimple },
        ...(can_pin ? [{ id: "widget", label: widget_for(profile.id) ? "Remove from desktop" : "Add to desktop", icon: Sticker }] : []),
        { id: "new", label: "New profile", icon: Plus },
        { separator: true },
        { id: "delete", label: "Delete profile", icon: Trash, danger: true },
      ],
      { anchor }
    );
    if (choice === "edit") edit_profile(profile);
    else if (choice === "widget") await toggle_widget(profile);
    else if (choice === "new") new_profile();
    else if (choice === "delete") await delete_profile(profile);
  }

  $effect(() =>
    win.on_back(() => {
      if (editing && (editing.kind === "visit" || profiles.length > 0)) {
        editing = null;
        return true;
      }
      if (comparing) {
        selected_id.value = null;
        return true;
      }
      return false;
    })
  );

  $effect(() => win.set_title(comparing ? "All profiles" : (selected?.name ?? null)));
</script>

<div class="@container grid h-full grid-rows-[auto_1fr_auto]">
  <Toolbar class="flex-nowrap">
    <div class="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto p-1 [scrollbar-width:none]" role="group" aria-label="Profiles">
      {#if profiles.length > 1}
        <Button variant="quiet" size="sm" pressed={comparing} onclick={() => ((selected_id.value = ALL), (editing = null))}><UsersThree />All</Button>
      {/if}
      {#each profiles as profile (profile.id)}
        {@const timer = running_of(file.value, profile.id)}
        <Button
          variant="quiet"
          size="sm"
          pressed={!comparing && selected?.id === profile.id}
          class="max-w-40"
          onclick={() => ((selected_id.value = profile.id), (editing = null))}
          oncontextmenu={(event) => {
            event.preventDefault();
            profile_menu(profile, anchor_of(event));
          }}
        >
          <span aria-hidden="true">{profile.emoji}</span>
          <span class="truncate">{profile.name}</span>
          {#if timer}<span class={cn("size-1.5 shrink-0 animate-pulse rounded-full", SWATCH[profile.color])} title="Timer running"></span>{/if}
        </Button>
      {/each}
    </div>
    {#if profiles.length > 0}
      <IconButton label="New profile" size="sm" onclick={new_profile}><Plus /></IconButton>
      {#if selected}
        <IconButton label="Profile options" size="sm" onclick={(event) => profile_menu(selected, anchor_of(event))}><DotsThree weight="bold" /></IconButton>
      {/if}
    {/if}
  </Toolbar>

  <div class="flex min-h-0 flex-col">
    {#if file.error}
      <div class="flex items-center gap-2 border-b border-foreground/8 bg-warning/10 px-3 py-2 text-ui">
        <Warning weight="fill" class="size-4 shrink-0 text-warning" />
        <span class="min-w-0 flex-1">Your log couldn't be read. The next change replaces it.</span>
      </div>
    {/if}

    <div class="min-h-0 flex-1 overflow-auto">
      {#if !file.ready}
        <div class="grid h-full place-items-center"><Spinner label="Loading the log" /></div>
      {:else if editing?.kind === "profile"}
        {@const edit = editing}
        {@const existing = profiles.find((p) => p.id === edit.id)}
        <ProfileEditor
          bind:draft={edit.draft}
          is_new={edit.id === null}
          can_cancel={profiles.length > 0}
          onsave={() => save_profile(edit)}
          ondelete={() => existing && delete_profile(existing)}
          oncancel={() => (editing = null)}
        />
      {:else if editing?.kind === "visit"}
        {@const edit = editing}
        <VisitEditor
          bind:draft={edit.draft}
          mode={edit.mode}
          ran={edit.ran}
          profile_name={profiles.find((p) => p.id === edit.profile)?.name ?? ""}
          now={clock.now}
          onsave={() => save_visit(edit)}
          ondelete={() => delete_visit(edit)}
          oncancel={() => (editing = null)}
        />
      {:else if profiles.length === 0}
        <EmptyState icon={Toilet} title="Who's keeping a log?" description="Add a profile for yourself, a child or a pet. Each one gets its own timer and dashboard.">
          {#snippet actions()}<Button variant="primary" onclick={new_profile}><Plus weight="bold" />Add profile</Button>{/snippet}
        </EmptyState>
      {:else if comparing}
        <CompareView
          file={file.value}
          now={clock.now}
          onopen={(profile) => (selected_id.value = profile.id)}
          onstart={start}
          onstop={stop}
        />
      {:else if selected}
        {@const profile = selected}
        <ProfileView
          {profile}
          visits={visits_of(file.value, profile.id)}
          running={running_of(file.value, profile.id)}
          now={clock.now}
          onstart={() => start(profile)}
          onstop={() => stop(profile)}
          oncancel={() => cancel(profile)}
          onadd={() => add_past(profile)}
          onedit={(visit) => (editing = { kind: "visit", id: visit.id, profile: profile.id, mode: "edit", ran: 0, draft: draft_of(visit) })}
        />
      {/if}
    </div>
  </div>

  <StatusBar>
    <span>{profiles.length} {profiles.length === 1 ? "profile" : "profiles"}</span>
    <span>{file.value.visits.length} {file.value.visits.length === 1 ? "visit" : "visits"}</span>
    <span class="hidden @md:inline">{app_data_path(app_id, LOG_FILE)}</span>
  </StatusBar>
</div>
