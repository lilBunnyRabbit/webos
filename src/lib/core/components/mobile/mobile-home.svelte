<script lang="ts">
  import kernel, {
    display_name,
    type AppId,
    type AppsService,
    type DesktopItem,
    type MobileDesktopService,
    type NotificationsService,
    type UiService,
    WidgetStyle,
  } from "$lib/core/api";
  import { UiOverlay } from "$lib/core/api/services/ui/type";
  import { pack_pages, type HomePages } from "$lib/core/api/services/desktop/home-layout";
  import { clamp_widget_size } from "$lib/core/api/services/apps/widget";
  import type { WidgetSize } from "$lib/core/api/services/apps/type";
  import { clamp, cn } from "$lib/core/utils";
  import type { Dimensions, Position } from "$lib/core/utils/type";
  import { HOLD_MS, long_press } from "$lib/core/utils/long-press";
  import { motion_ms } from "$lib/core/utils/motion";
  import {
    ArrowsOutSimple as ArrowsOutSimpleIcon,
    Layout as LayoutIcon,
    MagnifyingGlass as MagnifyingGlassIcon,
    Minus as MinusIcon,
    Plus as PlusIcon,
    SquaresFour as SquaresFourIcon,
  } from "phosphor-svelte";
  import { flushSync, onDestroy } from "svelte";
  import type { Attachment } from "svelte/attachments";
  import { fade } from "svelte/transition";
  import { background_menu, remove_item } from "../desktop/desktop-actions";
  import WidgetBody from "../desktop/widget-body.svelte";
  import { widget_surface } from "../desktop/widget-style";
  import { Button, IconButton } from "../ui";
  import { add_widget_menu, EDIT_HOME_ITEM, home_item_menu, pick_apps, pin_app } from "./home-actions";
  import { home_gesture } from "./home-gesture";
  import { drop_index, measure_grid, slot_position } from "./home-grid";
  import HomeIcon from "./home-icon.svelte";
  import LetterIndex from "./letter-index.svelte";

  const desktop = $derived(kernel.service<MobileDesktopService>("desktop"));
  const apps = $derived(kernel.service<AppsService>("apps"));
  const ui = $derived(kernel.service<UiService>("ui"));

  const PICK_MS = 200;
  const DRAG_SLOP = 8;
  /** Holding a dragged item this close to the side turns the screen. Narrow, or dropping in an outer column would turn it too. */
  const TURN_ZONE = 28;
  const TURN_DELAY = 600;
  const SLIDE_MS = 280;
  const SETTLE_MS = 220;

  let scroller = $state<HTMLElement>();
  let size = $state.raw<Dimensions>({ width: 0, height: 0 });
  let scroll_left = $state(0);
  const grid = $derived(measure_grid(size));

  const typing = () => document.activeElement?.matches("input, textarea, [contenteditable]") ?? false;

  // The phone's keyboard shrinks the stage. Repacking for it would throw icons onto other screens behind a dialog, and a
  // change saved meanwhile would keep them there.
  const measure: Attachment<HTMLElement> = (element) => {
    const observer = new ResizeObserver(() => {
      const next = { width: element.clientWidth, height: element.clientHeight };
      if (typing() && next.width === size.width && next.height < size.height) {
        if (element.contains(document.activeElement)) document.activeElement?.scrollIntoView({ block: "nearest" });
        return;
      }
      size = next;
      element.scrollTop = 0;
    });
    observer.observe(element);
    return () => observer.disconnect();
  };

  const editing = $derived(ui.overlay === UiOverlay.HOME_EDIT);
  const edit = () => ui.open(UiOverlay.HOME_EDIT);
  const browsing = $derived(ui.overlay === UiOverlay.LAUNCHER);

  interface Drag {
    item: DesktopItem;
    start: Position;
    point: Position;
    /** This hold opened edit mode, so letting go without moving just leaves the item there. */
    entered: boolean;
    moving: boolean;
    /** The item's top-left on the track, and the track's scroll, when it was picked up. */
    origin: Position;
    scroll: number;
    others: DesktopItem[][];
    to: { page: number; index: number };
  }
  let drag = $state.raw<Drag | null>(null);
  let turn_timer: ReturnType<typeof setTimeout> | undefined;
  let sliding = $state<number | null>(null);
  let slide_frame = 0;

  /**
   * While a drag runs and settles, items keep their place in the DOM and only their position changes: a node the browser
   * moves drops its transition.
   */
  let held = $state.raw<{ order: Map<string, number>; name: string } | null>(null);
  let settle_timer: ReturnType<typeof setTimeout> | undefined;

  interface Resize {
    name: string;
    start: Position;
    /** Cells on screen when it started: fewer than `from` for a widget wider than the screen. */
    shown: WidgetSize;
    from: WidgetSize;
    size: WidgetSize;
    /** The screens as shown when it started. The saved ones could take a shrunk widget back to an earlier screen, away from the finger. */
    pages: DesktopItem[][];
  }
  let resize = $state.raw<Resize | null>(null);

  const with_size = (pages: DesktopItem[][], name: string, next: WidgetSize) =>
    pages.map((page) => page.map((item) => (item.name === name && item.kind === "widget" ? { ...item, size: next } : item)));
  const pack = (pages: DesktopItem[][]) => pack_pages(pages, grid.columns, grid.rows);

  const settled = $derived(size.width === 0 ? [] : pack(resize ? with_size(resize.pages, resize.name, resize.size) : desktop.pages()));
  const screens = $derived.by(() => {
    if (drag?.moving) {
      const { others, item, to } = drag;
      return pack(others.map((page, index) => (index === to.page ? [...page.slice(0, to.index), item, ...page.slice(to.index)] : page)));
    }
    return editing ? [...settled, []] : settled;
  });
  const shown_pages = () => settled.map((slots) => slots.map(({ item }) => item));
  const names = (): HomePages => settled.map((slots) => slots.map(({ item }) => item.name));

  const slots = $derived.by(() => {
    const flat = screens.flatMap((page, index) => page.map((slot) => ({ ...slot, page: index })));
    const order = held?.order;
    return order ? flat.sort((a, b) => (order.get(a.item.name) ?? Infinity) - (order.get(b.item.name) ?? Infinity)) : flat;
  });

  const count = $derived(Math.max(1, screens.length));
  const page = $derived(size.width === 0 ? 0 : clamp(Math.round(scroll_left / size.width), 0, count - 1));
  const empty = $derived(size.width > 0 && settled.length === 0);

  const at = (event: MouseEvent): Position => ({ x: event.clientX, y: event.clientY });
  const page_of = (name: string) => screens.findIndex((page) => page.some(({ item }) => item.name === name));

  /** Runs on the main thread, so a dragged item stays under the finger while the screens pass below it. */
  function slide_to(target: number) {
    cancelAnimationFrame(slide_frame);
    if (!scroller) return;
    const element = scroller;
    const from = element.scrollLeft;
    const distance = clamp(target, 0, count - 1) * size.width - from;
    const duration = motion_ms(SLIDE_MS);
    if (distance === 0) return;
    sliding = clamp(target, 0, count - 1);
    const begin = performance.now();
    const step = () => {
      const progress = duration === 0 ? 1 : clamp((performance.now() - begin) / duration, 0, 1);
      element.scrollLeft = from + distance * (1 - (1 - progress) ** 3);
      // The scroll event comes a frame later, and a dragged item would trail the screens by that frame.
      scroll_left = element.scrollLeft;
      if (progress < 1) {
        slide_frame = requestAnimationFrame(step);
        return;
      }
      sliding = null;
      if (drag?.moving) follow(drag.point);
    };
    step();
  }

  function slide_to_entry(name: string) {
    flushSync();
    const target = page_of(name);
    if (target !== -1) slide_to(target);
  }

  function stop_turning() {
    clearTimeout(turn_timer);
    turn_timer = undefined;
  }

  // Leaving edit mode removes the handles under a held pointer, so their capture is never lost.
  $effect(() => {
    if (editing) return;
    cancel();
    resize = null;
  });

  onDestroy(() => {
    stop_turning();
    clearTimeout(settle_timer);
    cancelAnimationFrame(slide_frame);
  });

  function pick(name: string, point: Position) {
    const entered = !editing;
    if (entered) flushSync(edit);
    const slot = slots.find(({ item }) => item.name === name);
    if (!slot || !scroller) return;
    navigator.vibrate?.(8);
    const { x, y } = slot_position(slot, grid);
    const others = screens.map((page) => page.flatMap(({ item }) => (item.name === name ? [] : [item])));
    const index = screens[slot.page].findIndex(({ item }) => item.name === name);
    drag = {
      item: slot.item,
      start: point,
      point,
      entered,
      moving: false,
      origin: { x: slot.page * size.width + x, y },
      scroll: scroller.scrollLeft,
      others,
      to: { page: slot.page, index },
    };
  }

  const lifted_position = (drag: Drag): Position => ({
    x: drag.origin.x + drag.point.x - drag.start.x + scroll_left - drag.scroll,
    y: drag.origin.y + drag.point.y - drag.start.y,
  });

  function follow(point: Position) {
    if (!drag || !scroller) return;
    const target = sliding ?? page;
    const slot = slots.find(({ item }) => item.name === drag!.item.name);
    const span = slot?.size ?? { w: 1, h: 1 };
    const { x, y } = lifted_position({ ...drag, point });
    const center = { x: x - scroll_left + (span.w * grid.cell.width) / 2, y: y + (span.h * grid.cell.height) / 2 };
    const index = drop_index(drag.others[target], drag.item, center, grid);
    if (index !== drag.to.index || target !== drag.to.page) navigator.vibrate?.(4);
    drag = { ...drag, point, moving: true, to: { page: target, index } };

    const area = scroller.getBoundingClientRect();
    const side = point.x < area.left + TURN_ZONE ? -1 : point.x > area.right - TURN_ZONE ? 1 : 0;
    const next = target + side;
    if (side === 0 || next < 0 || next >= drag.others.length) return stop_turning();
    if (sliding !== null) return;
    turn_timer ??= setTimeout(() => {
      turn_timer = undefined;
      slide_to(next);
      if (drag) follow(drag.point);
    }, TURN_DELAY);
  }

  function move(point: Position) {
    if (!drag) return;
    if (!drag.moving) {
      if (Math.hypot(point.x - drag.start.x, point.y - drag.start.y) <= DRAG_SLOP) return;
      clearTimeout(settle_timer);
      held = { order: new Map(slots.map(({ item }, index) => [item.name, index])), name: drag.item.name };
    }
    follow(point);
  }

  function drop(point: Position) {
    const finished = drag;
    if (!finished) return;
    stop_turning();
    if (!finished.moving) {
      drag = null;
      if (!finished.entered) menu(finished.item, point);
      return;
    }
    const { name } = finished.item;
    const shown = screens.map((page) => page.map(({ item }) => item.name));
    const changed = JSON.stringify(shown.filter((page) => page.length > 0)) !== JSON.stringify(names());
    const target = page_of(name);
    flushSync(() => {
      drag = null;
      if (changed) desktop.save_pages(shown);
    });
    const landed = page_of(name);
    if (landed !== target && scroller) {
      // The drag emptied a screen before this one and it's gone: jump along with it, with nothing sliding across.
      cancelAnimationFrame(slide_frame);
      sliding = null;
      held = null;
      flushSync();
      scroller.scrollLeft = landed * size.width;
      return;
    }
    settle_timer = setTimeout(() => (held = null), SETTLE_MS);
  }

  function cancel() {
    stop_turning();
    drag = null;
    held = null;
  }

  /** Adds new entries, in order, to the end of screen `target`, and shows where they went: a full screen passes them on. */
  function place(added: string[], target: number) {
    const pages = names().map((page) => page.filter((name) => !added.includes(name)));
    (pages[target] ??= []).push(...added);
    desktop.save_pages(pages);
  }

  async function add_apps(ids: AppId[]) {
    const target = page;
    const added: string[] = [];
    for (const id of ids) {
      const name = await pin_app(id);
      if (!name) continue;
      added.push(name);
      place(added, target);
    }
    if (added.length > 0) slide_to_entry(added[0]);
    return added.length;
  }

  async function add_picked() {
    await add_apps(await pick_apps());
  }

  async function add_from_list(id: AppId) {
    if ((await add_apps([id])) === 0) return;
    kernel.service<NotificationsService>("notifications").notify(id, { title: "Added to the home screen", message: apps.get(id)?.name });
  }

  async function add_widget(point: Position) {
    const target = page;
    const name = await add_widget_menu(point);
    if (!name) return;
    place([name], target);
    slide_to_entry(name);
  }

  function background(point: Position) {
    void background_menu(point, [
      ...(editing ? [] : [{ item: EDIT_HOME_ITEM, run: edit }]),
      { item: { id: "add_apps", label: "Add apps", icon: PlusIcon }, run: () => void add_picked() },
      { item: { id: "add_widget", label: "Add widget", icon: LayoutIcon }, run: () => void add_widget(point) },
    ]);
  }

  const menu = (item: DesktopItem, point: Position) =>
    void home_item_menu(item, point, { editing, pages: names(), on_edit: edit, on_moved: () => slide_to_entry(item.name) });

  function tap_outside(event: MouseEvent) {
    if (!editing || (event.target as Element).closest("[data-home-name], [data-home-keep]")) return;
    ui.close();
  }

  // The field takes the focus before the tap's handler returns: a phone only opens its keyboard for a focus inside the tap.
  const search = () => flushSync(() => ui.open(UiOverlay.LAUNCHER));

  type Widget = Extract<DesktopItem, { kind: "widget" }>;
  const limits_of = (item: Widget) => apps.get(item.app_id)?.widget_size;

  /** `wanted` within the app's range and the screen, and no bigger than what keeps the widget on the screen it's on. */
  function fit_size(item: Widget, wanted: WidgetSize, pages: DesktopItem[][]): WidgetSize {
    const home = (next: WidgetSize) => pack(with_size(pages, item.name, next)).findIndex((page) => page.some((slot) => slot.item.name === item.name));
    const from = home(item.size);
    const next = clamp_widget_size({ w: Math.min(wanted.w, Math.max(grid.columns, item.size.w)), h: Math.min(wanted.h, Math.max(grid.rows, item.size.h)) }, limits_of(item));
    while (home(next) !== from && next.h > item.size.h) next.h--;
    while (home(next) !== from && next.w > item.size.w) next.w--;
    return home(next) === from ? next : item.size;
  }

  function resize_start(event: PointerEvent, item: Widget, shown: WidgetSize) {
    if (!event.isPrimary) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    resize = { name: item.name, start: at(event), shown, from: item.size, size: item.size, pages: shown_pages() };
  }

  function resize_move(event: PointerEvent, item: Widget) {
    if (!resize || resize.name !== item.name) return;
    const dx = Math.round((event.clientX - resize.start.x) / grid.cell.width);
    const dy = Math.round((event.clientY - resize.start.y) / grid.cell.height);
    const wanted = { w: dx === 0 ? resize.from.w : resize.shown.w + dx, h: dy === 0 ? resize.from.h : resize.shown.h + dy };
    const next = fit_size({ ...item, size: resize.from }, wanted, resize.pages);
    if (next.w === resize.size.w && next.h === resize.size.h) return;
    navigator.vibrate?.(4);
    resize = { ...resize, size: next };
  }

  function resize_end() {
    const finished = resize;
    if (!finished) return;
    resize = null;
    if (finished.size.w !== finished.from.w || finished.size.h !== finished.from.h) void resize_to(finished.name, finished.size);
  }

  /** Smaller, it may fit on the screen before, where it was saved: the home goes along. */
  async function resize_to(name: string, next: WidgetSize) {
    if (await desktop.resize_widget(name, next)) slide_to_entry(name);
  }

  function resize_key(event: KeyboardEvent, item: Widget, shown: WidgetSize) {
    const w = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const h = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (w === 0 && h === 0) return;
    event.preventDefault();
    void resize_to(item.name, fit_size(item, { w: w === 0 ? item.size.w : shown.w + w, h: h === 0 ? item.size.h : shown.h + h }, shown_pages()));
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -- a tap on empty space leaves edit mode; Escape and Done do from the keyboard. -->
<div class="relative isolate flex h-full flex-col pt-[env(safe-area-inset-top)] select-none [-webkit-touch-callout:none]" onclick={tap_outside}>
  <div class="contents" inert={browsing}>
    <!-- touch-pan-x: a pull down would refresh the page. -->
    <div
      bind:this={scroller}
      {@attach measure}
      {@attach long_press({ on_menu: background, ignore: "[data-home-name], [data-home-keep]" })}
      {@attach home_gesture({
        hold_ms: () => (editing ? PICK_MS : HOLD_MS),
        mouse_drags: () => editing,
        on_pick: pick,
        on_move: move,
        on_drop: drop,
        on_cancel: cancel,
        on_menu: (name, point) => {
          const item = desktop.items().find((entry) => entry.name === name);
          if (item) menu(item, point);
        },
      })}
      onscroll={(event) => (scroll_left = event.currentTarget.scrollLeft)}
      class={cn(
        "relative mt-3 flex min-h-0 flex-1 touch-pan-x overflow-x-auto overflow-y-hidden overscroll-contain [scrollbar-width:none]",
        !drag?.moving && sliding === null && "snap-x snap-mandatory"
      )}
      role="region"
      aria-label="Home screen"
    >
      {#each { length: count }, index (index)}
        <div class="h-full w-full shrink-0 snap-start snap-always" data-home-page={index}></div>
      {/each}

      <ul class="absolute inset-y-0 left-0 w-full">
        {#each slots as { item, page: slot_page, x, y, size: span }, index (item.name)}
          {@const lifted = drag?.item.name === item.name}
          {@const moving = lifted && !!drag?.moving}
          {@const spot = slot_position({ x, y }, grid)}
          {@const place = moving ? lifted_position(drag!) : { x: slot_page * size.width + spot.x, y: spot.y }}
          <li
            data-home-name={item.name}
            class={cn(
              "absolute top-0 left-0",
              held && !moving && "transition-[translate] duration-200 ease-out",
              (lifted || held?.name === item.name) && "z-10",
              resize?.name === item.name && "z-10"
            )}
            style:translate="{place.x}px {place.y}px"
            style:width="{span.w * grid.cell.width}px"
            style:height="{span.h * grid.cell.height}px"
          >
            <div
              class={cn("relative size-full", editing && !lifted && resize?.name !== item.name && "animate-jiggle")}
              style:--jiggle={item.kind === "widget" ? "0.4deg" : "1.2deg"}
              style:animation-delay="{-(index % 4) * 60}ms"
              style:animation-direction={index % 2 === 0 ? "alternate" : "alternate-reverse"}
            >
              {#if item.kind === "widget"}
                <div
                  class={cn(
                    "absolute inset-1.5 flex flex-col overflow-hidden rounded-2xl transition-[scale,box-shadow] duration-150",
                    widget_surface(item.style),
                    editing && item.style === WidgetStyle.CLEAR && "outline-1 -outline-offset-1 outline-foreground/30 outline-dashed",
                    lifted && "scale-[1.03] shadow-popover"
                  )}
                  role="group"
                  aria-label={item.label}
                >
                  <div class="min-h-0 flex-1 overflow-hidden" inert={editing}>
                    <WidgetBody {item} size={span} />
                  </div>
                  {#if editing}
                    <button type="button" class="absolute inset-0 rounded-2xl" aria-label="{item.label} options" onclick={(event) => menu(item, at(event))}></button>
                  {/if}
                  {#if resize?.name === item.name}
                    <span class="absolute top-2 right-2 rounded-md bg-primary px-1.5 py-0.5 font-mono text-2xs text-background tabular-nums">{span.w} × {span.h}</span>
                  {/if}
                </div>
                {#if editing && !lifted && limits_of(item)}
                  <button
                    type="button"
                    data-home-control
                    aria-label="Resize {item.label}, {span.w} by {span.h} cells"
                    title="Drag or use the arrow keys to change the size"
                    class="absolute right-0 bottom-0 z-10 grid size-11 cursor-nwse-resize touch-none place-items-end"
                    onpointerdown={(event) => resize_start(event, item, span)}
                    onpointermove={(event) => resize_move(event, item)}
                    onlostpointercapture={resize_end}
                    onkeydown={(event) => resize_key(event, item, span)}
                    oncontextmenu={(event) => event.preventDefault()}
                  >
                    <span
                      class={cn(
                        "grid size-7 place-items-center rounded-full bg-background-lighter text-primary shadow-raised ring-1 ring-foreground/12",
                        resize?.name === item.name && "bg-primary text-background"
                      )}
                    >
                      <ArrowsOutSimpleIcon class="size-4 -scale-x-100" weight="bold" />
                    </span>
                  </button>
                {/if}
              {:else}
                <button
                  class="group flex size-full flex-col items-center gap-1.5 rounded-2xl px-0.5 pt-2"
                  onclick={(event) => (editing ? menu(item, at(event)) : desktop.open(item, { anchor: at(event) }))}
                >
                  <HomeIcon {item} {lifted} />
                </button>
              {/if}
              {#if editing && !lifted}
                <button
                  type="button"
                  data-home-control
                  aria-label="Remove {display_name(item)}"
                  class={cn("absolute z-10 grid size-11 place-items-center", item.kind === "widget" ? "-top-2 -left-2" : "-top-2.5 left-[calc(50%-3.125rem)]")}
                  onclick={() => void remove_item(item)}
                  transition:fade={{ duration: motion_ms(120) }}
                >
                  <span class="grid size-6 place-items-center rounded-full bg-background-lighter text-foreground shadow-raised ring-1 ring-foreground/12">
                    <MinusIcon class="size-3.5" weight="bold" />
                  </span>
                </button>
              {/if}
            </div>
          </li>
        {/each}
      </ul>

      {#if empty}
        <div class="absolute inset-0 grid place-content-center justify-items-center gap-4 px-8 text-center" data-home-keep>
          <div class="flex flex-col items-center gap-1">
            <p data-wallpaper-label class="text-base font-medium">Your home screen is empty</p>
            <p data-wallpaper-label class="max-w-72 text-sm text-pretty text-foreground/80">Add the apps you use most, or hold anywhere for widgets.</p>
          </div>
          <Button size="lg" class="h-11" variant="primary" onclick={add_picked}><PlusIcon weight="bold" /> Add apps</Button>
        </div>
      {/if}
    </div>

    <div class="relative mx-auto flex h-8 w-full max-w-64 items-center justify-center" data-home-keep>
      <span class="flex gap-2 px-2 py-1" data-wallpaper-label aria-hidden="true">
        {#each { length: count }, index (index)}
          <span class={cn("size-2 rounded-full transition-[background-color,scale] duration-150", index === page ? "scale-110 bg-primary" : "bg-foreground/45")}></span>
        {/each}
      </span>
      <span class="sr-only" role="status">Screen {page + 1} of {count}</span>
      {#if count > 1}
        <button class="absolute top-1/2 left-0 h-11 w-1/2 -translate-y-1/2" aria-label="Previous screen" disabled={page === 0} onclick={() => slide_to(page - 1)}></button>
        <button class="absolute top-1/2 right-0 h-11 w-1/2 -translate-y-1/2" aria-label="Next screen" disabled={page === count - 1} onclick={() => slide_to(page + 1)}></button>
      {/if}
    </div>

    <div class="mx-auto flex h-15 w-full max-w-xl shrink-0 items-start px-4">
      {#if editing}
        <div class="flex w-full gap-2" data-home-keep in:fade={{ duration: motion_ms(150) }}>
          <Button size="lg" class="h-12 flex-1 rounded-full bg-background-lighter/90 px-2 shadow-raised ring-1 ring-foreground/12 backdrop-blur-md" onclick={add_picked}>Add apps</Button>
          <Button
            size="lg"
            class="h-12 flex-1 rounded-full bg-background-lighter/90 px-2 shadow-raised ring-1 ring-foreground/12 backdrop-blur-md"
            onclick={(event) => void add_widget(at(event))}>Add widget</Button
          >
          <Button size="lg" variant="primary" class="h-12 rounded-full px-6" onclick={() => ui.close()}>Done</Button>
        </div>
      {:else}
        <div class="flex h-12 w-full items-center rounded-full bg-background-lighter/90 pr-1 shadow-raised ring-1 ring-foreground/12 backdrop-blur-md">
          <button class="flex h-full min-w-0 flex-1 items-center gap-3 rounded-full pl-4 text-left text-base text-foreground/80 active:bg-foreground/6" onclick={search}>
            <MagnifyingGlassIcon class="size-5 shrink-0" weight="bold" />
            Search apps
          </button>
          <IconButton label="App Store" size="lg" class="size-11 rounded-full [&_svg]:size-6" onclick={() => apps.launch("app-library")}>
            <SquaresFourIcon weight="duotone" />
          </IconButton>
        </div>
      {/if}
    </div>
  </div>

  {#if !editing}
    <LetterIndex onlaunch={(id) => apps.launch(id)} onpin={(id) => void add_from_list(id)} />
  {/if}
</div>
