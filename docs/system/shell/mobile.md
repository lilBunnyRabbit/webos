# Mobile shell

Source: `src/lib/core/components/mobile/` · ADR: [ADR-016](../../adrs/016-mobile-support.md) (revisions 2026-10-12, 2026-10-25 hold to edit), [ADR-106](../../adrs/106-mobile-home-pages.md) (home in pages) · Brainstorms: [shell](../../brainstorm/2026-10-12_mobile-shell.md), [home in pages](../../brainstorm/2027-01-01_mobile-home.md), [hold to edit and the letter rail](../../brainstorm/2026-10-25_niagara-home.md)

The shell phones and tablets get. `load_shell()` (`components/platform-shell.ts`) imports it instead of `desktop-shell.svelte` when `kernel.platform` is `mobile`, and `os.svelte` renders what it loaded. That's the shell's one platform branch; below it, a few components and apps still read `kernel.platform` for touch behaviour (File Explorer's file list, Media Preview, App Store details, Activity Monitor's widgets section and several user apps). Each shell is its own chunk, so a phone never downloads the desktop shell and the other way round (ADR-036). Everything inside types against the mobile services: [`MobileWindowsService`](../services/windows.md#mobile) and [`MobileDesktopService`](../services/desktop.md#mobile-home). Try it on a desktop with `?platform=mobile`.

## Layout

```
mobile-shell.svelte        flex column, h-dvh, safe-area insets left/right, touch-action: manipulation
├─ DialogsHost anchored="sheet"   menus as bottom sheets, questions docked to the bottom; both swipe down
├─ main (stage)           container-type: size, isolate; the wallpaper (shell/desktop.md#wallpaper); logo mark watermark in the centre (any wallpaper but an image; a live wallpaper draws as the grid here, ADR-057)
│  ├─ mobile-home.svelte  screens of icons and widgets, page dots, search bar
│  │  └─ letter-index.svelte  app search over the home: recent, favourites, all apps with the letter rail, results
│  ├─ mobile-windows.svelte  every running window; the switcher when open
│  └─ ToastArea           top, centred, below the safe area
└─ nav-bar.svelte         back, home, running apps; the guide button while an app is on screen
```

No WebOS status bar: the device shows its own. `index.html` sets `viewport-fit=cover` and `interactive-widget=resizes-content` (the layout shrinks above the soft keyboard, so fixed rows like the Terminal's key row stay visible), and the shell pads with `env(safe-area-inset-*)`: the home and each app pad the top, the nav bar the bottom.

## State

| What | Where |
|------|-------|
| Which app is on screen | `windows.get_focused()`. `null` = home |
| Full app list, switcher or edit mode open | [UiService](../services/ui.md) `overlay`: `launcher` (app search), `switcher` or `notifications` (also the switcher), `home-edit` (ADR-028) |
| A finger held on the letter rail | Local `scrub` in `letter-index.svelte` (letter, pointer, picked app): it only lives while the finger is down |
| Screen on show, a drag, a resize | Local in `mobile-home.svelte`; the arrangement itself is [`desktop.pages()`](../services/desktop.md#mobile-home) |
| Search text, lit letter | Local in `letter-index.svelte`; the text clears whenever the panel closes |
| A favourite being dragged | Local `drag` in `letter-index.svelte` (row, offsets, drop slot); the order itself is `apps.favourites` (ADR-083) |

Two effects in the shell: a window coming on screen (a launch, a card picked, a file opened from elsewhere) closes the overlay, and `launcher` opening while an app is on screen (Mod+K, `ui launcher`, Getting started) sends the app home first, since the list is part of the home and sits under the windows. Going home leaves the overlay alone, so closing the on-screen app's card keeps the switcher open.

## Navigation

Buttons, not gestures: every screen edge belongs to the device (iOS: left edge back, bottom home indicator, top Control Center; Android: both edges back, bottom home).

| Button | Does |
|--------|------|
| Back | `ui.back()` ([ui](../services/ui.md#back)): closes app search, edit mode or the switcher; dismisses the top system dialog or menu, then the app's top sheet, when dismissible (a required one swallows back); asks the on-screen app (`windows.back(id)`, its `on_back` handlers, newest first); sends the app home (it keeps running). Nothing on home. The device's back gesture runs the same chain through the history guard |
| Home | Closes any layer and goes home |
| Running apps | Opens the switcher, or closes it (or the notification view of it). A `primary` badge shows the count of running apps; a `primary` dot (ringed in the bar colour) on the other corner means unread notifications |
| Guide | Only while an app is on screen and the switcher is shut: a 44px Phosphor `Question` at the bar's right end, absolutely placed so the three buttons above stay centred. Below 24rem the three buttons narrow to 56px and their gap to 12px, so they clear it down to 320px. `windows.toggle_guide(focused)` (ADR-085); filled and `pressed` while the guide shows. Mobile windows have no titlebar, so this stands in for the desktop's titlebar button ([window](window.md#guide)). Back closes the guide first (`windows.back`) |

While the app on screen is immersive the whole bar is gone ([Immersive](#immersive)).

Escape also closes an open layer, unless a menu or system dialog is up (a modal `<dialog>`: its Escape closes only itself). Every change runs through `view_transition()` (`$lib/core/utils/view-transition.ts`, shared with the desktop window motion): `document.startViewTransition` + `flushSync`, skipped under `prefers-reduced-motion` or Motion off (`motion_reduced()`). A rejected `ready` (hidden tab, a newer transition) is swallowed. App search opens and closes without one: it fades on its own, and its field has to take the focus inside the tap.

## Windows and switcher

`mobile-windows.svelte` renders every window in `windows.list()` order, keyed, so switching modes never remounts an app.

- **Normal:** each window is `absolute inset-0`; only the focused one shows (`hidden` otherwise, still mounted, like a minimized desktop window). It runs `animate-pop-in` each time it appears. With nothing focused, the layer is `pointer-events-none` and home takes the taps.
- **Switcher:** the same elements become a horizontal scroll-snap row on the scrim with `backdrop-blur-xl`. Cards are the live windows: a box of `66cqw × 66cqh` holding the window at full stage size (`100cqw × 100cqh`) with `scale: 0.66` (`--card-scale`), `inert`. Each card's column is exactly the card's width, so its header never widens it and a card always centres (the row's side padding is `(1 − scale) × 50cqw`). CSS `order` sorts them by `windows.recent()`, most recent first. Each has a 44px header: icon, name (truncates) with the Experimental badge under it for an experimental app (ADR-097), the unsaved dot, **Update** while `can_update` (an `ArrowsClockwise` icon button; an app-only update waits for the app's windows and its files are saved or the device is online; `apps.restart`, ADR-077 stage 3), **Install** while not installed (a `DownloadSimple` icon button), close button. A transparent button lies over the card:
  - tap opens it;
  - a long press (or right-click) opens its menu (`long_press` from `utils/long-press.ts`, `dialogs.menu` as a sheet): Full screen (brings the app on screen and makes it immersive) and Close {app};
  - a flick up past 96px closes the app (the card follows the finger and fades);
  - sideways is the browser scrolling the row (`touch-action: pan-x`). The first clear direction decides.
- **Top bar** (2026-11-08): one 40px row under the top safe area. Left, while there's anything for the notification center (notifications, background tasks, an app running in the background), a round bell chip with the notification count; it opens the notification center. Right, a quiet "Close all" while apps run. Neither is shown with nothing to show; "No running apps" sits centred when empty.
- **Notification center** (ADR-006 revision, collapsed 2026-11-08): `ui.overlay === "notifications"` (the chip, Alt+Shift+N, `ui notifications`) shows `NotificationList` full height in place of the cards, which stay mounted but hidden, with an "‹ Apps" button above it that switches the overlay back to `switcher`. Back, Home and the running-apps button close it entirely, like any overlay (`ui.back()` doesn't step back to the cards). Opening the switcher in either form marks everything read and hides the toasts, so the nav bar's unread dot means "new since you last opened it". Items sit on `bg-background-lighter shadow-raised`. Above the list, while background tasks run, an "N tasks running · Show" line (`NotificationList` `tasks` prop) launches Activity Monitor on its Tasks section; the mobile shell has no taskbar indicator ([tasks](../services/tasks.md)). Below it, while an app runs in the background (any tab), "{App} running in the background · Show" (or "N apps …") launches Activity Monitor on its Background section ([background](../services/background.md#ui)).
- Each card has `view-transition-name: window-{id}`, so opening and closing the switcher morphs between card and fullscreen.

`mobile-window.svelte` is the window body (and the exit button and insets while immersive, [Immersive](#immersive)): carries `data-window-id` like the desktop window (Activity Monitor observes it, dialogs anchor to it), sets the app context exactly like the desktop window, renders `WindowContent` (zoom 1, error boundary), the guide while `WindowFlag.GUIDE` is set ([window](window.md#guide)) and `WindowSheets`, pads the top safe area, and makes the app `inert` while a sheet or the guide is open. No titlebar: the guide button sits in the nav bar.

## Immersive

ADR-101 ([windows](../services/windows.md#immersive)). While the focused window has `WindowFlag.IMMERSIVE` and the switcher is shut, `mobile-shell.svelte` drops the `NavBar` and the stage takes its height, down to the bottom edge. `mobile-window.svelte` draws the exit button (`window/window-immersive-exit.svelte`: a 40px round quiet `IconButton` with `ArrowsInSimple`, `background/55` with a blur and a `foreground/10` ring, 0.5rem from the top-right of the app's area under the top safe area) and sets `--immersive-inset-top` / `--immersive-inset-right` on its `data-window-id` element (`window/window-immersive.ts`: 3rem on touch, 2.5rem with a mouse, `0px` otherwise). The page also asks for browser fullscreen, which on Android hides the status bar and the address bar too; on iPhone only the nav bar goes.

Ways out: the exit button, back (the device gesture through the history guard, `ui.back()` → `windows.back`), the browser leaving fullscreen (Android's back in fullscreen), another app coming on screen or home. Ways in: an app's own button (the play2d games' ⤢), the switcher card's long-press menu, `win immersive` and F11 with a keyboard.

## Home

`mobile-home.svelte` (ADR-106): screens of icons and widgets over the wallpaper, the page dots, and the search bar above the nav bar. Labels on the wallpaper carry `data-wallpaper-label`, so a photo wallpaper gives them (and the dots) a backing.

- **Grid** (`measure_grid`, `home-grid.ts`): columns and rows come from the measured size. Cells are at least 88 × 98px on a phone (always four columns) and 104 × 112px from 640px wide (up to eight columns), then stretch to fill the screen. The phone's keyboard doesn't count: while a text field has the focus, a screen that only got shorter keeps its grid, or a rename would repack the home behind its dialog and a change saved meanwhile would keep it. The focused field of a widget is scrolled into view instead.
- **Packing:** `pack_pages()` ([desktop](../services/desktop.md#mobile-home)) turns `desktop.pages()` into cells. Rotating or a smaller screen only changes what's shown, never the file.
- **Screens** scroll natively (`snap-x snap-mandatory`, one at a time) with `touch-action: pan-x`, so a pull down is never a page refresh. Items sit in one absolutely placed list across all screens, positioned by `translate`: moving one to another screen never remounts a widget.
- **Entries** (`home-icon.svelte`): a 56px tile with the app's icon, badge and download ring, a bare glyph for files and folders, a two-line label; " · missing" in `error` for a shortcut to an unknown app. Tap opens through `desktop.open`.
- **Widgets** take `min(w, columns) × min(h, rows)` cells, inset 6px, in their style (`widget_surface`, ADR-034), the app's component inside (`components/desktop/widget-body.svelte`).
- **Dots:** one per screen, the current one `primary`. The left half of the strip goes back a screen and the right half on (two 44px buttons, "Previous screen" and "Next screen").
- **Search bar:** "Search apps" opens [app search](#app-search); the `SquaresFour` button at its end opens the App Store. `flushSync` around `ui.open("launcher")` puts the focus in the field before the tap's handler returns, which is the only time a phone opens its keyboard.
- **Empty:** "Your home screen is empty" with an Add apps button.
- **Hold to edit** (2026-10-25, owner: "Cant we do it like apple has it"; `home-gesture.ts`): holding an entry or a widget 450ms (`HOLD_MS`, the slop is `long-press.ts`'s 16px) opens edit mode at once, with no menu in between: a vibration, the item lifts and the same touch carries on as a drag. Letting go without moving leaves it there, in edit mode. Moving before the hold is a swipe. A mouse right-click on an item opens the item menu instead; a mouse never holds.
  - **Why touch events.** Samsung Internet claimed a still finger as a pan before a pointer-based hold could fire and sent `pointercancel`, after which pointer events never resume (the 2026-10-13 removal, then the grips of 2026-10-19). Touch events keep coming after that, so the gesture runs on them: a non-passive `touchstart` on the scroller makes it a blocking touch region; while the hold is pending every `touchmove` inside the slop is cancelled, so a drifting finger never hands the browser a move to start a scroll with (past the slop it's a swipe and the browser gets the rest of the touch); once the hold fires every `touchmove` is cancelled (still cancelable, no scroll has started) and drives the drag, and the cancelled `touchend` stops the click. The move, end and cancel listeners sit on the touched node itself, because a touch keeps its first target even when edit mode re-renders around it. `touchcancel` drops the drag where it started. A touch `contextmenu` (Android's own long press, early on Samsung Internet) while the hold is pending picks up at once.
  - **Item menu** (`home-actions.ts`): a right-click, or a tap on an item in edit mode. Open, Edit home screen (in edit mode the keyboard's moves instead: Move left and Move right within the screen, To previous screen and To next screen, which land at that screen's front; `move_entry`, disabled where there's nowhere to go), Style › Card / Glass / Clear (widgets only), Rename, Delete / Remove shortcut / Remove widget, Uninstall… (shortcuts and widgets of user apps), Properties. Rename, delete and properties are `desktop-actions.ts`'s flows.
  - **Empty space menu:** hold the background (`$lib/core/utils/long-press.ts`): Edit home screen (not while editing), Add apps and Add widget, then the desktop's background menu (`background_menu(point, lead)`: New folder, Paste, Change wallpaper or theme). Sort by isn't offered.
- **Edit mode:** the `home-edit` overlay in [ui](../services/ui.md), so Back, the device's back gesture and Escape leave it like any layer; opening the search or switcher, or an app coming on screen, ends it too, and so do Done and a tap on empty space. Add apps, Add widget and Done take the search bar's place, so no icon moves under the held finger. Every item jiggles (`animate-jiggle`: ±1.2° for entries, ±0.4° for widgets through `--jiggle`; none under reduced motion or Motion off). One empty screen shows at the end.
  - **Drag.** A press held 200ms (`PICK_MS`) picks an item up, so a quick swipe still turns the screen; with a mouse, a press that moves 8px. `drop_index()` tries the item at every place on the screen and takes the one whose cells are nearest to its centre; the other items slide to where that leaves them (200ms), each new place vibrates. While it runs and settles the items keep their DOM order, since a node the browser moves drops its transition.
  - **Across screens.** Holding within 28px of a side for 600ms (`TURN_ZONE`, `TURN_DELAY`) turns the screen, again and again while held. The slide runs on the main thread with snapping off, so the item stays under the finger. Dropping on a full screen pushes its last item to the front of the next. Letting go saves the screens as shown; a screen the drag emptied goes away and the view jumps along with it.
  - **Remove badge:** a "−" in a 24px `background-lighter` circle on each item's top-left corner, 44px hit area; it runs the desktop's remove flow with its confirmation.
  - **Resize:** a widget whose app has a `widget_size` gets a round `ArrowsOutSimple` handle on its bottom-right corner (44px hit area, pointer capture). Dragging changes width and height in whole cells within the app's range, never past what keeps the widget on its screen, with a "w × h" chip and a vibration per step; losing capture writes it through `desktop.resize_widget`. A widget wider than the screen keeps its own width until the width is dragged. With the handle focused the arrow keys do the same.
  - Widget bodies are `inert`; a transparent button over each one opens its menu.
- **Adding** always goes to the end of the screen on show; a full one passes the overflow on, and the home slides to where the first new item landed. **Add apps** (`add-apps-dialog.svelte`, loaded on first use) is a sheet with every installed app, a search field and checkboxes; apps with a shortcut on home are ticked and off, Done pins the rest in the order they were ticked. **Add widget** is a menu of installed apps with a widget.

### App search

`letter-index.svelte`: a full-screen panel over the home, shown exactly while `ui.overlay === "launcher"`, so Back, Home, Escape and an app taking focus close it through `ui` (ADR-028). The search bar, `ui launcher` and Mod+K open it, always with the focus in the field. A tap on empty space and launching an app close it. The field is on top, so results stay clear of the keyboard, with the App Store button beside it. Scrolling the list by touch puts the keyboard away. Closing clears the text and hands the focus back to what had it.

- **Without text:** up to four **Recent** apps as icon tiles (`apps.recent`, long press adds Clear recent), **Favourites**, then every installed app under its letter (`group_by_letter`).
- **With text:** `search_apps()` (`services/apps/search.ts`: name, then id and keywords, then description and category, one typo forgiven in long words), best match first and tinted. A "Not installed" section follows with an **Install** icon button beside each row (tapping the row opens the app without installing it, ADR-077), then **Related** from the sentence search (`SentenceSearch`, the ranker loaded on the first keystroke, no AI row). "No apps match" once the ranker is in and nothing fits. Enter opens the best match: the first installed result, else the first not installed, else the first related.
- **Letter rail:** `#` and A–Z (`LETTERS`, `services/apps/letters.ts`) down the right edge, letters without an app dimmed, pointer only (`aria-hidden`, `touch-action: none`, pointer capture). Touching a letter scrolls the list to it (to the next one with apps when it has none), dims the other sections and shows the letter in a bubble beside the finger; sliding more than 12px left of the rail picks one of that letter's apps, and letting go there launches it. The letter at the top of the list is lit while scrolling. Left out while searching and when the stage is under 24rem tall, where letters would be too small to hit.
- **Favourites** (ADR-083): `apps.favourites` in their order ([apps](../services/apps.md#favourite-apps-adr-083)), hidden when empty. The list runs the home's `home_gesture` (`data-home-name` per row, the rows' own long press off): a tap opens the app; hold, then move, lifts the row and the others slide out of its way (`home-drag.ts`: `drop_index`, `shift_of`, `clamp_offset`, autoscroll near the edges); letting go saves the order with `apps.move_favourite()`. Hold and let go without moving opens the row's `app_menu`; a mouse drags at once and right-clicks for the menu.
- Rows are `AppRow`s with the shared `app_menu` on long press (an experimental app's row has the Experimental badge under its name, ADR-097): Add to home screen (onto the screen on show, with a toast; disabled when pinned), **Add to favourites** / **Remove from favourites**, Uninstall… for user apps; Open and Install when not installed. Each row's icon carries the download ring (`AppProgress`).

## Swipe down to dismiss

Every bottom sheet on the phone closes with a downward swipe (2026-10-22, owner: "not all drawers that popup have slide down?"). One attachment does it, `swipe_dismiss` (`$lib/core/utils/swipe-dismiss.ts`, math in `sheet-gesture.ts`), and a kit `Grabber` on top shows it; the pattern is [Bottom sheets](../../design/patterns.md#bottom-sheets).

- **Touch only.** A mouse never drags a sheet, so the desktop is unchanged. It listens to touch events, not pointer events: whether the sheet or the browser gets a drag depends on the scroller under the finger at the moment the drag starts, and only a cancelled `touchmove` can take a gesture from the browser.
- **Claiming.** The first move decides: mostly downward, and no element between the finger and the sheet scrolled down (`scrollTop > 0`), then the sheet owns the drag and every `touchmove` is cancelled; otherwise it's the page's for the rest of the touch. A drag on a range slider is never the sheet's. An element laid out in flow (`position: static`) isn't a sheet: a game's stats panel at a wide size is a side panel.
- **Moving.** `translate` follows the finger down; up, and down on a sheet that can't be dismissed and doesn't set `swipe_cancels`, it rubber-bands (approaches 56px, never reaches it).
- **Release.** Past 25% of the sheet's height, or a flick faster than 0.5 px/ms over the last 100ms, it slides off the bottom (200ms) and calls `on_dismiss`; a flick back up keeps it. Otherwise it springs back. Motion off (`motion_reduced()`) skips both animations, the swipe still closes.
- **Same path.** `on_dismiss` is the surface's own Cancel or Back: `entry.resolve(null)` for system dialogs and window sheets (so `dismissible: false` and the close guards hold), the app's own close for in-app sheets. A surface still showing after `on_dismiss` (a guard said no, or it only hid) comes back to rest; one playing a Svelte outro (`inert`) is left alone.

| Surface | Before | Now |
|---------|--------|-----|
| Context menus, Open with (system, anchored) | Back, scrim | + swipe, grabber |
| System questions: Properties, Rename, new-app announcements, Restore, home Delete, the introduction | Centred; Back, scrim, buttons | Docked to the bottom; dismissible ones + swipe and grabber; required ones (`dismissible: false`: Restore, Delete and other confirms, the introduction) only rubber-band |
| Window sheets: prompt, file and save pickers, app sheets (Warren's templates, Soundboard's clip and pad dialogs, Bulk Rename, Properties) | Centred in the window; Back, Esc, Cancel | Docked to the window's bottom (`animate-sheet-in`); + swipe, grabber |
| Window confirm (`window.confirm`), save changes, conflict | Centred; buttons only (ADR-025: a confirm needs an explicit answer) | Docked; rubber-band only, no grabber |
| In-app sheets: Warren's More, Ask's commands, Shopping List's item editor | Back, Esc, scrim, Done | + swipe, kit `Grabber` |
| Game stats and rules panels (17 games, below `@3xl` or `@5xl`) | The toolbar toggle | + swipe, grabber (hidden when it's a side panel) |

Not given the swipe, on purpose:

- **Notification center.** A full-screen form of the switcher, not a sheet; the list scrolls. "‹ Apps" returns to the cards; Back, Home and the running-apps button close it.
- **The switcher.** Full screen, sideways scroll plus flick-up cards.
- **AI gate.** An in-app empty state, not a layer.
- **Kit popovers** (Waveform's help, Image Editor's Save as, `Select`'s picker): anchored popovers, not sheets, on every size; light dismiss.

## Services read

`windows` (as `MobileWindowsService`), `desktop` (as `MobileDesktopService`), `apps` (listings, recent, favourites, install state), `store` (`AppProgress`, the download ring), `dialogs`, `notifications` (toasts, the nav bar's unread dot), `ui` (launcher, switcher and edit overlays, `back()`), `settings` (wallpaper).

## Known gaps

- Apps aren't adjusted for phone widths yet (second pass). Most assume a desktop-sized window.
- Two device backs with no tap between them leave WebOS: Chrome skips a history entry pushed without a gesture, so the guard re-arms only on the next tap ([ui](../services/ui.md#back)).
- No virtual keyboard handling beyond what `h-dvh` gives.
- Docked questions keep their desktop widths (a confirm is 24rem, capped to the screen), so they float as cards rather than spanning the width.
- Swipe to dismiss is checked with CDP touch in emulated Chromium, not yet on a phone.
- Hold-to-edit, dragging across screens, swiping and the rail are checked with CDP touch in emulated Chromium, not yet on a Samsung phone. Headless Chromium doesn't snap after a touch swipe; check swipes in a headed one.
- The rail has no keyboard or screen reader path of its own; the search field and the list stand in.
- No app folders, no swipe down for search and no dragging out of the app list (ADR-106, later).
- On iPhone the keyboard overlays the page, so the last rows of the list sit under it until the list is scrolled, which puts the keyboard away.
