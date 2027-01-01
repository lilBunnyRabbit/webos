# Shell

The parts of the OS around apps. Source: `src/lib/core/components/`.

## Desktop

- Surface: the wallpaper. The default Grid preset is the theme's `desktop` colour (the darkest shade, Brand Light's cream page) with a soft glow two shades above it from the top (a gradient between shades of one surface) and a dot at every icon-cell corner in `foreground/14`, the grid icons snap to. Other presets: Glow (no dots), Tint (one `primary` glow from the bottom right), Plain. A user image may be dimmed toward the `desktop` colour and blurred; on an image, labels get a `background/72` backing. Live wallpapers (desktop only) draw on a canvas in theme tokens: Pew Pew turns each grid dot into a turret (`foreground` dot and barrel) firing `primary` bolts with a glow, `primary` sparks on a window edge and an `accent` puff on a hit. Their overlay layer sits above windows and below toasts, the taskbar and dialogs, and never takes the pointer.
- Cells are 88px. An app is a 44px `rounded-xl` tile on `background-light` with `shadow-raised` and a hairline around its 24px glyph. Files and folders have no tile: a bare 40px glyph (files duotone at `foreground/85`, folders `primary` fill) with a soft shadow. So the tile itself says "program", with no shortcut arrow. Every icon has a two-line `text-2xs` label below.
- Hover lifts the tile 2px and tints the cell `foreground/6`; keyboard focus tints `foreground/8` with the cottontail ring. Selected icons are `primary/14` with a `primary/40` inset ring. A drag shows the browser's ghost and a `foreground/6` outline on each target cell; a folder under the drag lights up `primary/18` with a `primary/70` ring. See [Selection](patterns.md#selection-and-drag).

- **Widgets:** an app's live view on the desktop, spanning whole cells (ADR-034). A `rounded-xl` `background-light` card with `shadow-raised` and a `foreground/10` hairline, inset 4px from its cells. A 24px title strip on top (the app's glyph and the widget's name in `text-2xs` at 65%, a hairline below) is the handle: it selects, drags and opens like an icon. Selected: a 2px `primary/40` ring and the strip in `primary/14`. The body is the app's. A Quick Notes sticky is tinted `primary/8`. A resizable widget has a grip in its bottom-right corner: a 10px rounded ◢ in `foreground/40` (`foreground/80` on hover, `primary` while dragging) on a 24px hit area, shown on hover, focus, selection and while resizing; the cursor is `nwse-resize`. A resize shows a 2px outline over the target cells with a `w × h` chip in the corner: `foreground/30` on `foreground/6` with a `background-light` chip when it fits, `error/60` on `error/10` with an `error` chip when it's refused.
  - **Styles** (per widget, its menu's Style): that card is **Card**. **Glass**: `background-light/50` with `backdrop-blur-lg` and a `foreground/8` hairline, no shadow. **Clear**: no background, ring or shadow; the title strip and grip fade in on hover, focus or selection, the strip on a blurred `background-light/70` backing. Selection keeps its `primary/40` ring in all three. Content on Clear lifts off the wallpaper with `.bare-text` (a soft dark drop shadow, plus a `background` halo on photos) and drops its own panels: Clock loses its dial fill and divider. On the phone the same three surfaces apply, and a Clear widget shows a dashed `foreground/30` outline in edit mode.

## Windows

- Frame: `rounded-xl`, `bg-background`, a hairline ring (`foreground/8`, focused `foreground/16`), `shadow-window` / `shadow-window-focused`. Maximized drops the radius, ring and shadow.
- Titlebar: 40px, `bg-background-light`, hairline below. App icon (duotone) and the window's title (else the app name) in `text-ui font-medium`, then an 8px `primary` dot while it has unsaved changes; unfocused windows fade the title to 80%.
- Controls: kit `IconButton`s (28px, quiet), in order: Guide (`Question`, pressed while the guide shows; F1), Copy link (a menu: Copy link, Copy solo link), Pop out (where Document Picture-in-Picture exists; disabled while unsaved), minimize, maximize, close. Close turns `bg-error text-background` on hover. Zoom is a `− 100% +` group that appears on titlebar hover or focus (always visible when zoom isn't 100%); the percentage is the "Reset zoom" button.
- Right-click the titlebar for its menu: Full screen (F11), Minimize, Maximize or Restore, Close.
- **Full screen** (ADR-101): the window covers the window area with no titlebar, no frame and no radius, and the page goes browser fullscreen. One way out sits in its top-right corner: a small round quiet button (`ArrowsInSimple`, 32px, 40px on touch) on `background/55` with a light blur and a `foreground/10` hairline, 0.5rem in. Apps keep their own controls clear of it through `--immersive-inset-top` / `--immersive-inset-right`, like a notch; kit toolbars do it on their own.
- Double-click the titlebar to maximize or restore. Drag snaps show a `primary/10` preview with a `primary/60` hairline.
- Guide (ADR-085): a modal over the content like a window sheet: a scrim and a `max-w-lg` card on `background-lighter`, centred (docked at the bottom with a grabber on phones): icon tile, name and "How to play" / "How to use it", the pitch in a `background-light` card, the guide's markdown at `text-sm` (or the description), the highlight cards; a footer with a primary Got it (no × of its own: the scrim, the Guide button, Escape and Back close it too). The same overlay on phones (opened from the nav bar's `?`) and in solo tabs (a header `?`).
- **Where windows open:** where that app's last window was closed. A second window of an open app steps 28px down and right from it. An app's very first window is centred, a little above the middle, at about two thirds of the area. A window never opens partly off screen.
- **Motion:** windows fade and grow from 96% when they open (140ms) and shrink away when they close (100ms). Minimizing flies the window into its taskbar button and restoring flies it back out; maximize and snap morph between frames. A new window takes the keyboard. The loading spinner only appears when an app takes longer than 300ms.

## Taskbar

- A floating dock: a `rounded-2xl` `bg-background-light/90` bar with `backdrop-blur` and `shadow-popover`. It follows the taskbar position setting (horizontal or vertical). While a window is maximized it goes flush: no margin, no radius or shadow, a hairline toward the window, so the two read as one surface. It morphs into and out of that shape together with the window.
- **One gap everywhere: 8px.** Screen edge to dock, dock to windows, screen edges to snapped windows, and between snapped windows. The dock's strip pads only its screen-edge sides; the side facing the windows takes its 8px from the window area's snap inset.
- Order: start button (the logo mark in `primary`), a hairline separator, running windows, and the tray at the far end.
- **Experimental:** an app whose meta sets `experimental` (ADR-097) carries a `warning` Badge reading "Experimental" wherever its name shows with room: App Store cards (under New / Updated), rows and the app page, Discover's Featured cards, start menu tiles under the name (not Recent), the phone's app list rows (not its Recent), Game Hub, the new-app announcement, the window title bar after the title and the phone switcher's card header. Never on desktop icons, taskbar buttons or the phone's pinned home entries, where it would crowd the name or the user named the entry. `components/apps/experimental-badge.svelte` is the one place the label is written.
- **App badges:** an app's manifest `badge` count sits on its icon's top-right corner wherever the icon shows (desktop tile, taskbar button, start menu, the phone's home and app list). It's a `primary` pill, 16px high, with mono-width digits in `text-background` and a `background-light` ring that cuts it from the tile. The tray's unread count uses the same pill.
- Window buttons are 40px `rounded-xl` at the default size. The focused window gets a `foreground/10` fill, a filled icon and a 16px `primary` bar; other open windows show a small dot; minimized windows dim their icon.
- **Grouping:** one button per app. Several windows of one app add a count pill in the button's bottom-right corner (`foreground` with `text-background` digits and the same `background-light` ring as badges); a click lists the windows in a menu above the button.
- **Size:** small, medium (default) or large: 32, 40 or 48px buttons. Icons, separators, the bar and the show desktop sliver scale with them; badges and text don't.
- **Auto-hide:** the dock overlays the screen and slides off its edge, leaving a 4px sliver. Pointing at it, focusing it, opening the start menu or notification center, or dragging over it brings it back at once; it slides away 2s after. It stays a floating dock over a maximized window.
- The clock shows mono 24-hour `HH:MM` and a short date in `text-2xs`, and ticks on the minute. With Show seconds on it reads `HH:MM:SS` in tabular digits and ticks every second; a vertical dock gives `:SS` its own small line.

## Start menu

- A popover anchored to the dock (CSS anchor positioning): flush with the dock's start edge, 8px off it, opening away from the screen edge the taskbar is on and flipping if it doesn't fit.
- It's a floating layer: `bg-background-lighter`, `shadow-popover`, on the shared scrim, so it reads as on top even over a window.
- A large search field (focused on open) finds apps by name, then id, keywords, description and category, best match first; Enter launches the first match once something is typed. Beside it a quiet "All apps" button with the `SquaresFour` glyph opens App Store, the structured view (categories with counts, filters, details).
- With nothing typed, the user's Favourites come first (same tiles, their own order; dragging one opens a `primary/12` gap where it lands and the others slide), then Recent, then apps grouped into sections (Productivity, Media, Utilities, Developer, Games, then System), each an overline over a 4-column grid of icon tiles. A pin button appears on hover or focus.
- Typing `>` makes it the command palette: rows of mono command ids with a muted description and their shortcut as `Kbd` chips, then the args' completions. Output appears in a field-surface card above the rows with an "Open in Terminal" quiet button.
- Footer: the logo mark, the name, and the build version in mono.

## Updating

- "Update and reload" covers both shells with a full-viewport takeover like the introduction: the `desktop` colour with its glow, one card in two panes: status (logo mark in `primary`, "Updating WebOS" in `text-base font-semibold` over `v{old} → v{new}` in mono `text-2xs`, the steps, Restart now at the foot) and What's new (every release in full, kind badges, scrolling). Side by side from a `@2xl` container, stacked below it. Release notes are never clamped: the person waiting reads them.
- Three steps in `text-ui`: done ones get a `primary` check, the current one a spinner, upcoming ones a dot at 65%. It stays until the page navigates away.

## Introduction

- First boot only, or replayed from Settings › About. A full-viewport takeover, not a window: the `desktop` colour with a soft glow at the top. Logo lockup top left, Skip top right.
- One page at a time in a `max-w-3xl` column: an overline step, a `text-2xl` title (the Hello page uses `text-3xl` under the logo mark), a lead at 65%, then content. Display sizes are only used here.
- Content is cards (`background-light`, `ring-foreground/8`, tinted icon tile + title + one or two lines). Warnings get a `warning` tile.
- Footer: page dots (the current one is a `primary` pill), Back (quiet) and Next (primary, `lg`). Pages enter with `animate-pop-in`.
- Install is the second page, right after Hello: the one place the intro asks for an action. A single card with a `primary` ring (`ring-2 ring-primary/40`), a larger icon tile and two lines on why, then the state: a `primary` `lg` "Install WebOS" button, "Installed" with a `success` check, or the platform's manual steps in an inset hint box.
- Preferences chosen here (theme, taskbar) apply live and use the same controls as Settings (`ThemeCard`, `Segmented`).

## Tray and notification center

- The tray is one button: a bell (filled when something's unread) with a `primary` count badge, then the clock. It opens the notification center.
- The center is a popover like the start menu, flush with the dock's far end: `rounded-2xl bg-background-lighter shadow-popover` over the scrim, a "Notifications" header with a quiet "Clear all", then the entries. Entries are toasts without the shadow, with the sender and time as a `text-2xs` line above the title. Empty: an `EmptyState` with the bell.
- Looking is reading: the badge counts what arrived since the center was last open.

## Toasts

- Stacked in the desktop corner nearest the tray, `w-80`, `rounded-xl bg-background-lighter shadow-popover`, sliding in from the right.
- A tinted icon tile per type (`info`, `warning`, `error`, `progress` → primary). Title `text-ui font-semibold`, message at 80%.
- Actions are small buttons: the first is primary, the rest secondary. Progress shows a 4px primary bar.

## Solo

A `#/solo/{id}` link opens one app on its own, full page, on every platform ([system reference](../system/shell/solo.md), ADR-047). No desktop, taskbar, dock or window frame.

- **Header:** one strip on `bg-background` with a `foreground/10` hairline below, 44px (52px on touch), padded by the top safe area. The app's duotone icon, the window's title and its unsaved dot, like a titlebar without controls. At the far end a `primary` `sm` "Open WebOS" link with the logo mark and an `ArrowSquareOut`; it opens the OS in a new tab, so this one keeps its state.
- **Body:** the app fills the rest at zoom 100%, no frame, radius or shadow. Toasts sit top right (top centre on phones); menus are dropdowns on desktop and sheets on phones.
- **Closed or broken:** an `EmptyState`: "{App} is closed" with a primary Reopen, or `tone="error"` "This link can't open".

## Mobile

Phones and tablets share one shell ([system reference](../system/shell/mobile.md)). Same tokens, same surfaces; bigger touch targets.

- **No edge gestures.** Every screen edge belongs to the device. Navigation is a three-button bar (back, home, running apps), 40px buttons on `bg-background-light/90` with `backdrop-blur-xl` and a hairline on top, padded by the bottom safe area. The running-apps button carries a `primary` count badge and fills when the switcher is open.
- **No status bar of our own.** The device has one. Apps and home pad the top safe area.
- **Full screen** (ADR-101): an app can drop the nav bar too, and on Android the browser's bars, leaving the round exit button in its top-right corner; back also leaves it. A long press on a switcher card offers it for any app.
- **Home:** screens of icons (ADR-106), swiped sideways. The desktop surface and the logo mark centred as a watermark in `primary/10`. Four columns on a phone, up to eight on a tablet; cells stretch to fill the screen. An app is a 56px `rounded-2xl` tile on `background-light` with `shadow-raised` and a hairline around a 30px glyph, files and folders a bare 48px glyph, a two-line `text-xs` medium label below (`text-2xs` under 22rem wide). Widgets sit among them in their style. Under the screens the page dots (8px, the current one `primary`), then the **search bar**: a 48px pill on `background-lighter/90` with a blur, a hairline and `shadow-raised`, "Search apps" and a quiet `SquaresFour` App Store button. No clock (that's a widget), no dock.
- **Letter rail:** in the app search, `#` and A–Z in `text-2xs` semibold down the right edge, `foreground/80`, empty letters at 38%; the current letter scales up in `primary`. Touching it scrolls the list to that letter, dims the rest to 30% and shows a `primary` letter bubble beside the finger.
- **Long press** is the right-click on the background and in the app lists: 450ms, a short vibration, then the menu. On a home entry or widget it opens edit mode instead, iOS-style ([Rearranging on a phone](patterns.md#selection-and-drag)): every item jiggles with a "−" badge on its top-left corner, and the held item lifts and follows the finger while the others slide to where it leaves them; held at a side it turns the screen. Add apps, Add widget and a `primary` Done take the search bar's place as pills. A resizable widget has a 28px round `background-lighter` handle with a `primary` diagonal arrow on its bottom-right corner, with a `primary` "w × h" chip while dragging. Tapping an item opens its menu; tapping empty space or Done ends it.
- **App search:** covers the home on `desktop/95` with a blur. A 48px pill field on top, focused, with the quiet `SquaresFour` App Store button beside it. Empty: up to four Recent apps as the home's icon tiles, Favourites, then app rows (a 44px `background-light` tile with `shadow-raised` and a hairline, the name in `text-xl`) under `text-2xl` letter headings, the passing letter in `primary`. Typing: one list, best match first on `foreground/8`, then Not installed (with a quiet install icon button) and Related. Holding a favourite and moving lifts it (scaled, `shadow-popover`) while the others slide aside.
- **Switcher:** the scrim with a strong blur behind a row of live app cards at 66%, centred, `rounded-2xl`, `shadow-window-focused`, a `foreground/12` hairline, each under a header exactly the card's width: the app's icon, the name (truncating, the Experimental badge under it), Install or Update as small icon buttons, and close. Flick a card up to close it. One quiet top row: a round bell chip with the notification count on the left, a quiet "Close all" text button on the right, away from the cards. The chip opens the notifications as a full-height list in place of the cards on `background-lighter` tiles, with "‹ Apps" back; the running-apps button shows a `primary` dot when one is unread.
- **Motion:** shell changes (opening an app, the switcher, going home) run as View Transitions; cards morph to fullscreen. Apps pop in (`animate-pop-in`) when they come on screen. All of it respects reduced motion.
- **Toasts** come from the top, centred.
