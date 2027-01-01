<script lang="ts">
  import kernel, { search_apps, UiOverlay, type AppId, type AppListing, type AppsService, type UiService, type WindowsService } from "$lib/core/api";
  import { group_by_letter, LETTERS } from "$lib/core/api/services/apps/letters";
  import { clamp, cn } from "$lib/core/utils";
  import type { Position } from "$lib/core/utils/type";
  import { HOLD_MS, long_press } from "$lib/core/utils/long-press";
  import { motion_ms } from "$lib/core/utils/motion";
  import { DownloadSimple as DownloadSimpleIcon, MagnifyingGlass as MagnifyingGlassIcon, SquaresFour as SquaresFourIcon } from "phosphor-svelte";
  import { fade } from "svelte/transition";
  import { untrack } from "svelte";
  import AppRow from "../apps/app-row.svelte";
  import ExperimentalBadge from "../apps/experimental-badge.svelte";
  import { app_menu } from "../apps/app-actions";
  import { SentenceSearch } from "../apps/sentence-search.svelte";
  import { IconButton, Input } from "../ui";
  import { autoscroll_step, clamp_offset, drop_index, shift_of, type Slot } from "./home-drag";
  import { home_gesture } from "./home-gesture";
  import HomeIcon from "./home-icon.svelte";

  interface Props {
    onlaunch: (id: AppId) => void;
    /** Adds the app to the screen the home is on. */
    onpin: (id: AppId) => void;
  }

  let { onlaunch, onpin }: Props = $props();

  const apps = $derived(kernel.service<AppsService>("apps"));
  const ui = $derived(kernel.service<UiService>("ui"));
  const windows = $derived(kernel.service<WindowsService>("windows"));

  /** Past this far left of the rail the finger stops picking letters and starts picking apps. */
  const PICK_ZONE = 12;
  const DRAG_SLOP = 8;
  const RECENT_COUNT = 4;

  const installed = $derived(apps.listings({ installed: true }));
  const by_letter = $derived(group_by_letter(installed));
  const filled = $derived(LETTERS.filter((letter) => by_letter.has(letter)));

  let query = $state("");
  const filtering = $derived(query.trim() !== "");
  const matches = $derived(filtering ? search_apps(installed, query) : []);
  const sections = $derived(filtering ? [] : filled);
  const gettable = $derived(filtering ? search_apps(apps.listings({ installed: false }), query) : []);
  $effect(() => {
    if (filtering) void apps.catalogue();
  });
  // No AI row: phones have no on-device model.
  const sentence = new SentenceSearch<AppListing>({ apps: () => apps.listings(), query: () => query, shown: () => [...matches, ...gettable] });
  const best = $derived(matches[0] ?? gettable[0] ?? sentence.related[0]);

  const recent = $derived(
    apps.recent
      .flatMap((id) => apps.get(id) ?? [])
      .slice(0, RECENT_COUNT)
      .map((manifest) => ({ manifest, item: { kind: "shortcut", name: manifest.id, label: manifest.name, app_id: manifest.id } as const }))
  );
  const favourites = $derived(apps.favourites.flatMap((id) => apps.get(id) ?? []));
  const experimental = $derived(new Set(apps.listings().flatMap((listing) => (listing.experimental ? [listing.id] : []))));

  /** Hold a favourite and move to reorder it; hold and let go for its menu. Lives only while a finger is down. */
  interface Drag {
    id: AppId;
    from: number;
    start: Position;
    point: Position;
    moving: boolean;
    /** In list coordinates, measured once the row first moves; transforms don't touch `offsetTop`. */
    origin: number;
    slots: Slot[];
    stride: number;
    offset: number;
    to: number;
  }
  let drag = $state<Drag | null>(null);
  let favourites_list: HTMLElement | null = $state(null);
  let frame = 0;

  /** Lives only while a finger is down, so it stays here rather than in `ui`. */
  interface Scrub {
    letter: string;
    y: number;
    pick: AppId | null;
    pointer: number;
    rail: DOMRect;
  }
  let scrub = $state<Scrub | null>(null);
  let letter = $state<string | null>(null);

  const open = $derived(ui.overlay === UiOverlay.LAUNCHER);

  let rail: HTMLElement | null = $state(null);
  let panel: HTMLElement | null = $state(null);
  let filter: HTMLInputElement | null = $state(null);
  let opener: HTMLElement | null = null;
  let was_open = false;

  // Before the DOM update: the home content goes inert in it, which would drop the focus to the body.
  $effect.pre(() => {
    if (!open || was_open) return;
    const active = document.activeElement;
    opener = active instanceof HTMLElement && active !== document.body ? active : null;
  });

  $effect(() => {
    const now = open;
    untrack(() => {
      if (now && !was_open) arrive();
      else if (!now && was_open) leave();
      was_open = now;
    });
  });

  function arrive() {
    letter = null;
    filter?.focus({ preventScroll: true });
  }

  function leave() {
    query = "";
    scrub = null;
    favourite_cancel();
    const back = opener;
    opener = null;
    if (!windows.get_focused() && back?.isConnected) back.focus({ preventScroll: true });
  }

  const menu_options = { on_launch: close, on_pin: (id: AppId) => onpin(id) };

  function letter_at(y: number, area: DOMRect): string {
    return LETTERS[clamp(Math.floor(((y - area.top) / area.height) * LETTERS.length), 0, LETTERS.length - 1)];
  }

  function close() {
    ui.close();
  }

  function launch(id: AppId) {
    close();
    onlaunch(id);
  }

  /** The letter's section under the field, or the nearest one with apps. */
  function jump(to: string) {
    const index = LETTERS.indexOf(to);
    const target = by_letter.has(to) ? to : (filled.find((entry) => LETTERS.indexOf(entry) > index) ?? filled.at(-1));
    const section = panel?.querySelector<HTMLElement>(`[data-letter="${target}"]`);
    if (!panel || !section) return;
    panel.scrollTop = section.offsetTop;
    letter = target ?? null;
  }

  function scrub_start(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || !rail) return;
    const area = rail.getBoundingClientRect();
    rail.setPointerCapture(event.pointerId);
    scrub = { letter: letter_at(event.clientY, area), y: event.clientY, pick: null, pointer: event.pointerId, rail: area };
    jump(scrub.letter);
    navigator.vibrate?.(4);
  }

  function scrub_move(event: PointerEvent) {
    if (!scrub || event.pointerId !== scrub.pointer) return;
    if (event.clientX >= scrub.rail.left - PICK_ZONE) {
      const next = letter_at(event.clientY, scrub.rail);
      scrub.y = event.clientY;
      scrub.pick = null;
      if (next === scrub.letter) return;
      navigator.vibrate?.(4);
      scrub.letter = next;
      jump(next);
      return;
    }
    const rows = panel ? [...panel.querySelectorAll<HTMLElement>(`[data-letter="${letter}"] [data-scrub-app]`)] : [];
    const row = rows.find((element) => {
      const rect = element.getBoundingClientRect();
      return event.clientY >= rect.top && event.clientY < rect.bottom;
    });
    const pick = row?.dataset.scrubApp ?? null;
    if (pick && pick !== scrub.pick) navigator.vibrate?.(4);
    scrub.pick = pick;
  }

  function scrub_up(event: PointerEvent) {
    if (scrub && event.pointerId === scrub.pointer && scrub.pick) launch(scrub.pick);
  }

  function favourite_pick(id: AppId, point: Position) {
    const from = favourites.findIndex((manifest) => manifest.id === id);
    if (from === -1) return;
    navigator.vibrate?.(8);
    drag = { id, from, start: point, point, moving: false, origin: 0, slots: [], stride: 0, offset: 0, to: from };
  }

  function favourite_follow() {
    if (!drag?.moving || !favourites_list) return;
    const y = drag.point.y - favourites_list.getBoundingClientRect().top;
    drag.offset = clamp_offset(drag.slots, drag.from, y - drag.origin);
    const to = drop_index(drag.slots, drag.from, drag.offset);
    if (to !== drag.to) navigator.vibrate?.(4);
    drag.to = to;
  }

  function favourite_move(point: Position) {
    if (!drag || !favourites_list) return;
    drag.point = point;
    if (!drag.moving) {
      if (Math.hypot(point.x - drag.start.x, point.y - drag.start.y) <= DRAG_SLOP) return;
      const rows = Array.from(favourites_list.querySelectorAll<HTMLElement>(":scope > [data-home-name]"));
      drag.slots = rows.map((row) => ({ top: row.offsetTop, height: row.offsetHeight }));
      drag.stride = drag.slots[drag.from].height + (parseFloat(getComputedStyle(favourites_list).rowGap) || 0);
      drag.origin = drag.start.y - favourites_list.getBoundingClientRect().top;
      drag.moving = true;
      frame = requestAnimationFrame(favourite_autoscroll);
    }
    favourite_follow();
  }

  function favourite_autoscroll() {
    if (!drag?.moving || !panel) return;
    const rect = panel.getBoundingClientRect();
    const step = autoscroll_step(drag.point.y, rect.top, rect.bottom);
    if (step !== 0) {
      panel.scrollTop += step;
      favourite_follow();
    }
    frame = requestAnimationFrame(favourite_autoscroll);
  }

  function favourite_drop(point: Position) {
    const finished = drag;
    drag = null;
    cancelAnimationFrame(frame);
    if (!finished) return;
    if (finished.moving) {
      if (finished.to !== finished.from) apps.move_favourite(finished.id, finished.to);
      return;
    }
    const manifest = apps.get(finished.id);
    if (manifest) void app_menu(manifest, point, menu_options);
  }

  function favourite_cancel() {
    drag = null;
    cancelAnimationFrame(frame);
  }

  function favourite_translate(index: number): string | undefined {
    if (!drag?.moving) return undefined;
    const y = index === drag.from ? drag.offset : shift_of(index, drag.from, drag.to, drag.stride);
    return y === 0 ? undefined : `0 ${y}px`;
  }

  function follow() {
    if (scrub || !panel) return;
    const line = panel.scrollTop + 1;
    const passed = [...panel.querySelectorAll<HTMLElement>("[data-letter]")].filter((section) => section.offsetTop <= line);
    letter = passed.at(-1)?.dataset.letter ?? null;
  }
</script>

{#snippet row(app: AppListing)}
  <li class="flex items-center gap-2">
    <AppRow
      manifest={app}
      data-scrub-app={app.id}
      on_menu={(point) => void app_menu(app, point, menu_options)}
      onclick={() => launch(app.id)}
      class={cn("min-w-0 flex-1", filtering && app === best && "bg-foreground/8", scrub?.pick === app.id && "bg-primary/14 text-primary")}
    >
      {#if app.experimental}<ExperimentalBadge />{/if}
    </AppRow>
    {#if !apps.is_installed(app.id)}
      <IconButton label="Install {app.name}" class="size-11 shrink-0" onclick={() => apps.install(app.id)}><DownloadSimpleIcon weight="bold" /></IconButton>
    {/if}
  </li>
{/snippet}

{#snippet results(title: string, list: AppListing[])}
  {#if list.length > 0}
    <section class="pb-5" aria-label={title}>
      <p class="px-2 pb-1 text-2xs font-medium tracking-wide text-foreground/65 uppercase" aria-hidden="true">{title}</p>
      <ul class="flex flex-col gap-0.5">
        {#each list as app (app.id)}
          {@render row(app)}
        {/each}
      </ul>
    </section>
  {/if}
{/snippet}

{#if open}
  <div
    role="dialog"
    aria-label="Search apps"
    class="absolute inset-0 z-30 flex flex-col bg-desktop/95 pt-[env(safe-area-inset-top)] backdrop-blur-xl"
    transition:fade={{ duration: motion_ms(150) }}
  >
    <!-- The field sits on top, so the results under it stay clear of the phone's keyboard. -->
    <div class="mx-auto flex w-full max-w-2xl shrink-0 items-center gap-1 px-4 pt-3 pb-2">
      <Input
        class="flex-1 [&_input]:h-12 [&_input]:rounded-full [&_input]:pl-11 [&_input]:text-base [&>span]:left-4 [&>span_svg]:size-5"
        bind:value={query}
        bind:element={filter}
        size="lg"
        type="search"
        placeholder="Search apps"
        aria-label="Search apps"
        autocomplete="off"
        enterkeyhint="go"
        oninput={() => panel?.scrollTo({ top: 0 })}
        onkeydown={(event) => {
          if (event.key === "Enter" && filtering && best) launch(best.id);
        }}
      >
        {#snippet leading()}<MagnifyingGlassIcon weight="bold" />{/snippet}
      </Input>
      <IconButton label="App Store" size="lg" class="size-12 rounded-full [&_svg]:size-6" onclick={() => launch("app-library")}><SquaresFourIcon weight="duotone" /></IconButton>
    </div>

    <div class="relative mx-auto flex min-h-0 w-full max-w-2xl flex-1">
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -- a tap on empty space closes it; Escape does from the keyboard. -->
      <div
        bind:this={panel}
        onscroll={follow}
        ontouchmove={() => filter?.blur()}
        onclick={(event) => !(event.target as Element).closest("button, [role=status]") && close()}
        class={cn(
          "relative min-w-0 flex-1 overflow-y-auto overscroll-contain pt-2 pl-3 [scrollbar-width:none]",
          filtering ? "pr-3 pb-6" : "pr-12 pb-[calc(100cqh-14rem)]"
        )}
      >
        {#if filtering}
          {@render results("Apps", matches)}
          {@render results("Not installed", gettable)}
          {@render results("Related", sentence.related)}
          {#if !best && !sentence.pending}
            <p class="px-2 py-3 text-base text-foreground/65" role="status">No apps match</p>
          {/if}
        {:else}
          <div class={cn("transition-opacity duration-150", scrub && "opacity-30")}>
            {#if recent.length > 0}
              <section class="pb-5" aria-labelledby="letter-index-recent">
                <p id="letter-index-recent" class="px-2 pb-1 text-2xs font-medium tracking-wide text-foreground/65 uppercase">Recent</p>
                <ul class="grid grid-cols-4">
                  {#each recent as { manifest, item } (manifest.id)}
                    <li>
                      <button
                        class="group flex w-full flex-col items-center gap-1.5 rounded-2xl px-1 pt-2 pb-1"
                        {@attach long_press({ on_menu: (point) => void app_menu(manifest, point, { ...menu_options, recent: true }) })}
                        onclick={() => launch(manifest.id)}
                      >
                        <HomeIcon {item} wallpaper={false} />
                      </button>
                    </li>
                  {/each}
                </ul>
              </section>
            {/if}
            {#if favourites.length > 0}
              <section class="pb-5" aria-labelledby="letter-index-favourites">
                <p id="letter-index-favourites" class="px-2 pb-1 text-2xs font-medium tracking-wide text-foreground/65 uppercase">Favourites</p>
                <ul
                  bind:this={favourites_list}
                  class="relative flex flex-col gap-0.5"
                  {@attach home_gesture({
                    hold_ms: () => HOLD_MS,
                    mouse_drags: () => true,
                    on_pick: favourite_pick,
                    on_move: favourite_move,
                    on_drop: favourite_drop,
                    on_cancel: favourite_cancel,
                    on_menu: (id, point) => {
                      const manifest = apps.get(id);
                      if (manifest) void app_menu(manifest, point, menu_options);
                    },
                  })}
                >
                  {#each favourites as manifest, index (manifest.id)}
                    {@const lifted = drag?.id === manifest.id}
                    <li
                      data-home-name={manifest.id}
                      class={cn("relative", drag?.moving && !lifted && "transition-[translate] duration-200 ease-out", lifted && "z-10")}
                      style:translate={favourite_translate(index)}
                    >
                      <AppRow
                        {manifest}
                        onclick={() => launch(manifest.id)}
                        class={cn("transition-[background-color,scale,box-shadow]", lifted && "scale-[1.02] bg-background-light/90 shadow-popover")}
                      >
                        {#if experimental.has(manifest.id)}<ExperimentalBadge />{/if}
                      </AppRow>
                    </li>
                  {/each}
                </ul>
              </section>
            {/if}
          </div>
          {#each sections as section (section)}
            <section
              data-letter={section}
              class={cn("pb-5 transition-opacity duration-150", scrub && section !== letter && "opacity-30")}
              aria-label={section}
            >
              <p class={cn("px-2 pb-1 text-2xl font-medium transition-colors duration-150", section === letter ? "text-primary" : "text-foreground/65")} aria-hidden="true">
                {section}
              </p>
              <ul class="flex flex-col gap-0.5">
                {#each by_letter.get(section) ?? [] as app (app.id)}
                  {@render row(app)}
                {/each}
              </ul>
            </section>
          {/each}
        {/if}
      </div>

      {#if !filtering}
        <!-- Pointer only: the list itself is there for the keyboard and screen readers. Too short for a finger (a phone on its side, a small one with its keyboard up), it's left out. -->
        <div
          bind:this={rail}
          role="presentation"
          class="absolute inset-y-0 right-0 flex max-h-[36rem] w-11 touch-none flex-col items-center py-2 [@container_(height<24rem)]:hidden"
          aria-hidden="true"
          onpointerdown={scrub_start}
          onpointermove={scrub_move}
          onpointerup={scrub_up}
          onlostpointercapture={() => (scrub = null)}
          oncontextmenu={(event) => event.preventDefault()}
          onmousedown={(event) => event.preventDefault()}
        >
          {#each LETTERS as entry (entry)}
            <span
              class={cn(
                "grid min-h-0 w-full flex-1 place-items-center text-2xs font-semibold transition-[scale,color] duration-150 ease-out",
                (scrub?.letter ?? letter) === entry ? "scale-150 text-primary" : by_letter.has(entry) ? "text-foreground/80" : "text-foreground/38"
              )}
            >
              {entry}
            </span>
          {/each}
          {#if scrub}
            <span
              class="pointer-events-none absolute right-full mr-3 grid size-14 -translate-y-1/2 animate-pop-in place-items-center rounded-full bg-primary text-3xl font-semibold text-background shadow-popover"
              style:top="{scrub.y - scrub.rail.top}px"
            >
              {scrub.letter}
            </span>
          {/if}
        </div>
      {/if}
    </div>
  </div>
{/if}
