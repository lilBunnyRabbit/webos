# Patterns

How apps are put together. The app's root fills the window content, which is an `@container`, so layouts respond to the window size with container queries (`@md`, `@2xl`, …), never viewport breakpoints.

## App frames

**Document or viewer app** (File Explorer, Text Editor, Media Preview):

```
┌ Toolbar ──────────────────────────────┐  bg-background-light, 44px
│ content                               │  bg-background (or background-darker for media)
├ StatusBar ────────────────────────────┤  bg-background-light, 28px, mono metadata
```

`grid h-full grid-rows-[auto_1fr_auto]`; the middle row scrolls (`min-h-0 overflow-auto`).

A notice about the open document (Text Editor's "changed on disk") is a strip between toolbar and content: `bg-warning/10`, hairline below, a filled warning icon, one sentence in `text-ui`, then `sm` buttons (secondary, then the primary action last).

**Settings-style app** (Settings, Style Guide, Activity Monitor):

```
┌ SideNav ┬ page ─────────────────────────┐
│ search  │  h1 text-lg                   │  max-w-2xl (Style Guide 3xl), px-6 py-6, gap-6–8
│ GROUP   │  Section · Section · …        │
│ items   │  Related                      │
```

`SideNav` with the page as its child (drill-in): side by side from `@2xl`; below, a list of pages that drills into one, with a Back bar and the phone's Back. Group the pages under overlines when there are more than about seven. Persist the open section and `open` in window storage. Apps whose nav filters one view (App Store's categories) or switches tools inside a toolbar keep the tab row.

### Multi-tool app

**Image Tools, PDF Tools**: one app, a tool per section, each taking files. Clicking a tool's name tells you nothing about it, so the app opens on a home:

```
┌ SideNav ─┬ ToolHome ──────────────────────────┐
│ Home     │  h1 app name, one line             │
│ GROUP    │  GROUP                             │
│ tools    │  ┌ card ┐ ┌ card ┐                 │  icon, name, takes ("1 image"), one sentence
│ …        │  └──────┘ └──────┘                 │
```

- **Home is the default** when the app launches with no `section` and no files. Files (Open with, a drop on the icon) or a `section` prop still go straight to the tool. Home is the SideNav's top item (`House`, no group) and the first option of the narrow `Select`, and it is a value of the window's `section` (`storage.window`), not a launch prop.
- **One list feeds the nav and the home**: `{ value, label, icon, group, takes, description }`. Group the tools when there are more than about seven (Image Tools: Edit, Combine and cut, Size and format, Check and print).
- **Each tool's empty state shows the tool**, not its absence: an `EmptyState` with an `illustration` (before → after from the `tool-art` pieces), a title saying what it does, one sentence, 2–3 `steps`, the open action as the primary button and a `hint` for drop and paste. Apps whose tools work at once with no input (Color Tools, Dev Tools, RNG Tools) don't need a home: the tool itself is the explanation.

**Dashboard app** (Kernel, Example): a centered column (`mx-auto max-w-3xl`/`max-w-4xl p-6`) of `Section`s or cards.

## Toolbars

- Order: navigation (back, reload) → location (breadcrumb or title) → `flex-1` → filter → separator → actions.
- Controls are `size="sm"`. Icon buttons are `quiet`.
- A filter field narrows below `@lg` (`w-28`) rather than disappearing, and below `@md` stretches onto its own toolbar row, so an active filter can always be seen and cleared.
- **Files in, files out** ([ADR-104](../adrs/104-device-first-files.md)): a tool or viewer opens with `OpenButton` (`icon_only size="sm"`, first after navigation) and ends with `DownloadButton` as its primary action, both from `$lib/core/components/device`. Both go straight to the device; WebOS files are behind the arrow. The same `OpenButton`, labelled and primary, is the empty state's action.
  ```svelte
  <OpenButton icon_only size="sm" label="Open an image" accept={["image/*"]} {start_path} onopen={(paths) => load_at(paths[0])} />
  <DownloadButton variant="primary" size="sm" results={async () => ({ name, blob: await encode() })} onsave_as={save} />
  ```
- **When the result takes a step of its own** (Image Tools › Fit), the toolbar shows that step's button until there's a result, then `DownloadButton` in its place, so the way out never sits below the fold on a phone.
- **A save that asks nothing** writes to `results_folder(source_path, "Pictures")` (`$lib/core/utils/results-folder`): beside the source, or in that home folder for a dropped, pasted or device file. Never `parent_path(source.path)` on its own: a device file's folder is `/tmp/device`, emptied at the next boot.
- Status bars never wrap: they truncate and drop secondary items below `@sm`/`@md`.

## Game app

Tic-Tac-Toe, Minesweeper, 2048, Snake, Maze and the puzzle apps share one frame:

```
┌ Toolbar ─────────────────────────────────────┐  mode or difficulty (sm Segmented; a Select in narrow windows), stats toggle, New game (primary)
│        ┌──────────┐  ┌ stats ┐               │
│        │  board   │  │ panel │               │  square board, centered; stats panel at @3xl, a pressed toggle below
│        └──────────┘  └───────┘               │
│        status line                           │
├ StatusBar ───────────────────────────────────┤  score, best, the keys
```

- **Board:** square and as large as the window allows (sized in `cqmin`), with a `foreground/8` hairline. It takes the keyboard: a focusable `role="application"` (Snake, Maze) or a `role="grid"` of cells (Tic-Tac-Toe, Minesweeper), with an `aria-label` that names the keys.
- **Status line:** one short line under or over the board for whose turn it is or what just happened, `text-ui`, `aria-live="polite"`. Numbers that change go in the status bar in mono.
- **Stats panel (optional, Tic-Tac-Toe and Minesweeper):** a side panel from `@3xl` (wins, best times, streaks). Below that, a `pressed` "Statistics" `IconButton` in the toolbar shows it over the board.
- **Pause and end:** a `BoardOverlay` inside the board: the title ("Paused", "Game over"), one mono line (score, best), the primary action (Resume, Play again, New game) last. Starting cues that must not hide the board (Snake's "swipe to start") sit at its edge instead.
- **Touch:** swipes on the board; a direction pad only on `pointer-coarse`. Touch targets stay the kit's 36px; a dense board (Minesweeper Expert) may go down to 32px cells.
- **Helpers:** `$kit/games` has the non-visual parts: `key_direction` / `swipe_direction`, `grid_key_move` for arrows over a grid of cells, `region_edges` for thick borders between regions (Hutches, Plots), `path_step` and `grid_walk` for a path drawn by dragging (Hop), `Stopwatch` and `format_time`, `daily_seed`, and `track_play` for the shared play stats.

### Puzzle apps

Nonogram, Word Search, Sudoku, Futoshiki, Sun & Moon, Kakuro, Nurikabe, Hutches, Hop, Tunnels and Plots use the same frame, with a few rules on top:

- **Generated, never authored.** A puzzle is its size or difficulty plus a seed (`$lib/core/utils/random`). The generator keeps only puzzles its own solver proves have exactly one answer, so the player never has to guess. Saves store the seed and the player's marks, not the puzzle.
- **Toolbar:** size or difficulty, the input tool (Fill/Cross, Notes, Sea/Dot), Undo, Redo, Hint, a statistics toggle, New puzzle last. In narrow windows the tools move to a bar under the board, where a thumb reaches them.
- **Feedback follows the genre:** satisfied clues dim, broken rules turn `error`, and nothing reveals whether a legal move is right except Hint.
- **Hint** fixes the first wrong entry if there is one, otherwise gives the next cell logic can prove. Hints are counted, and best times only count solves without them.
- **Phones:** the board fills the width. When cells would fall below a finger's width, the board gets a zoom toggle and scrolls with its clue strips pinned rather than shrinking further.

## Breadcrumbs

Show the real path, not the history. `/` in mono, then each segment; the current one is `font-medium` and not clickable; separators are a small bold `CaretRight` (`size-3`) at `foreground/65`.

## Lists and tables

- Rows are 32px (`h-8`), `rounded-md`, hover `bg-foreground/6`, keyboard focus `bg-primary/12` plus an inset cottontail ring.
- Column headers: sticky, overline style (`text-2xs uppercase tracking-wide text-foreground/65`), hairline below.
- Names in `text-ui`; sizes, dates and ids in mono `text-2xs text-foreground/65 tabular-nums`, right-aligned when numeric.
- Folders use `primary` with the `fill` weight; files are `duotone` at `foreground/70`.
- Hide secondary columns in narrow windows (`hidden @md:block`).

## Settings pages

- One `Section` per topic, each with a one-line description that says what it controls.
- Inside: `SettingRow`s (label left, control right). Switches apply immediately; no Save button.
- Destructive settings (reset) go last, in their own section, with a `danger` button and a description of exactly what's lost and what's kept. The button asks first (`window.confirm` with `danger`).
- A page holds one subject. When a block outgrows it (a generator, a 17-token editor), it becomes a one-level subpage opened from a `SettingRow` with a button ("Create ›"); the subpage shows a breadcrumb (‹, parent, ›, current) instead of the `h1`, and Back leaves it before the page.
- **Search:** a field on top of the sidebar; results replace the page list, each with its label and where it lives ("Theme › Create a theme"). Picking one opens the page, scrolls to the row and rings it (`setting` anchors, `reveal_setting`). The index is a static list next to the app with a browser test that every id has an anchor; never a DOM scan (only one page is mounted).
- **Related:** a "Related" row at the bottom of a page: secondary `sm` buttons to neighbouring pages (with an arrow) and to apps that change the same thing (with the app's icon). Two or three, not a sitemap.
- Actions on a card (a saved theme) are reachable without right-click: a small ⋯ `IconButton` on the card opens the same menu.

## Empty, loading and error states

- **Loading:** `Spinner` centered for whole views; for lists, 5–6 skeleton rows (`bg-foreground/5 animate-pulse`) fading out downward.
- **Empty:** `EmptyState` with a duotone icon, a short title ("This folder is empty"), one line on what to do next, and an action when there's an obvious one. A tool waiting for its input gets the drawing, steps and hint instead (see [Multi-tool app](#multi-tool-app)).
- **Error:** the same component with `tone="error"`. The title names the thing in plain words ("Snake didn't load", "Couldn't open the image"); the description is one sentence on the likely cause and what to do; the actions are the way out (Try again first when it can work, then the bigger hammer, then Close). Colour stays on the icon tile, never the title. A raw technical message (a URL, a stack) goes in `details`, never in the description.

## Selection and drag

The desktop and File Explorer select the same way (`$lib/core/utils/selection.ts`).

- Click selects one; Ctrl/Cmd+click toggles; Shift+click selects the range from the last clicked; Ctrl/Cmd+A selects all; Esc clears.
- Drag on empty space draws the marquee: `primary/12` fill, `primary/60` hairline, `rounded-sm`. Ctrl/Cmd keeps what was selected.
- Selected items are `primary/14`. Keyboard focus is the ring only, so focus and selection never look alike.
- Right-click on a selected item acts on the whole selection; on an unselected one, it selects that one first. Menus say the count ("Delete 3 items"); actions that need one item (Rename, Properties, Save to disk, Open with) disappear for many. Deleting many asks once.
- Dragging moves. Dragged items fade to 40%; a folder under the drag is the target (`primary/18`, `primary/70` 2px ring). Name clashes on a drop keep both, without asking.
- Pointer only: phones and tablets keep tap and long press.
- **Rearranging on a phone** (the phone home): hold an item to enter edit mode, iOS-style. Items jiggle (`animate-jiggle`, a small `--jiggle` swing, none under reduced motion), each gets a "−" badge on its top-left corner (a 24px `background-lighter` circle with a hairline, 44px hit area), and the held item lifts (scaled up, `shadow-popover`) and follows the finger in the same touch. The others slide to where it leaves them; held at a side it turns to the next screen. In edit mode a tap opens the item's menu, a short press then move drags, a quick swipe turns the screen. Done, Back or a tap on empty space ends it. Hold-then-drag runs on cancelled touch events, never pointer events, or a browser that claims the touch as a pan ends it ([mobile](../system/shell/mobile.md#home)).
- Files dragged in from the computer are copied in, not moved, onto the same targets with the same highlight. No confirmation, no progress; failures toast.

## Paste and drop

Apps that take a file or a code (image tools, QR Reader, GIF Player, PDF Tools, Forms' answer codes) accept it three ways: Open…, a drop, and a paste.

- **Drop:** files dragged in from the computer (`has_files(event)`, `$kit/utils/image`) light the drop area with an inset 2px `primary` ring (`ring-2 ring-primary ring-inset`) while they're over it. Drags from inside the page are left alone.
- **Paste:** anywhere in the window, not only in a field, and straight after the window opens: no click first. Use the kit's attachment, never a hand-rolled `onpaste` (ADR-076):
  ```svelte
  <div {@attach active && paste_files({ win, accept: ["image/*"], multiple: true, onfiles: (files) => take(files) })}>
  ```
  It listens on the root's own document (so a popped-out window works), acts only while the window is focused with no sheet or system dialog up, and only for targets inside the window's frame (a focused window holds the keyboard on its frame, outside the app's root) or `body`. Files on the paste that match `accept` win, even in a field. Otherwise files copied in WebOS (Explorer, desktop, `copy`) when the system clipboard's text is still their paths. Otherwise text, which a field keeps unless `ontext(text, editable)` returns `true`. One usable file, or a `multiple` caller, goes straight to `onfiles`; several open the clipboard view to pick one. Anything it doesn't claim falls through to the browser.
- **The buttons paste too.** `OpenButton`'s arrow has **Paste…**, and the picker has it beside "This device…", which opens the clipboard view (the system clipboard's item and the WebOS copy, thumbnails, unaccepted items dimmed); it's the way in on a phone. Ctrl+V while the picker is up pastes into it.
- Pasting means opening. Where paste means inserting into a document (Moonrabbit and Proposals pictures, Warren, Paint and Hopsprite) the app keeps its own handler.
- A dropped or pasted file is a `File` in memory: nothing is written to OPFS until the user saves (ADR-031). The empty state says so, in its one line ("Open an image, drop it here or paste it.") or in a tool's `hint` ("Or drop an image anywhere here, or paste one.").

## Dialogs and menus

- **Menus at the cursor** (Open with): `rounded-xl bg-background-lighter p-1.5 shadow-popover`, an overline title, 36px items with icon tiles, on the shared scrim.
- **Questions** (Restore session): centered, `rounded-2xl p-5`, a tinted icon tile, a title phrased as a question, one line of context, then actions right-aligned: quiet dismiss, primary confirm (autofocused). The OS behind is dimmed and slightly blurred.
- **Announcements** (new apps, ADR-038; the manifest's `highlights` and `preview`): a wider centred card (`w-[36rem]`, `rounded-2xl`, `background-lighter`, capped at the viewport height with only the body scrolling). The top carries a soft `primary` glow fading to transparent (one brand colour into nothing, never into another brand colour), a primary "New app" badge (a `warning` "Experimental" one beside it for an experimental app, ADR-097), the app icon in a large raised tile in `primary`, the name at `text-xl`, one muted meta line and the description. Feature cards follow the introduction's point cards (tinted icon tile, title, one sentence), then a recessed strip saying where to find the app. The footer sits on `background-light` behind a hairline: page dots left, quiet Later and the primary Open right (autofocused). Unlike questions it is dismissible: nothing is lost by closing it. Past four items it becomes one list with an Open per row.
- All of them enter with `animate-pop-in`. Menus dismiss with Esc or an outside click (`closedby="any"`). Questions are shown with `dismissible: false` (`closedby="none"`): only their buttons close them, so a stray click can't throw away a session.
- Floating layers sit on `background-lighter`, one step above window chrome, so they read as on top even over a window.

## Context menus

Built with `dialogs.menu(items, { anchor })`, never by hand. Rows are 32px (44px on touch), a duotone icon at `foreground/80`, the shortcut in mono `text-2xs` at the end; arrows, Home, End and typeahead move through them. An item with `items` opens a submenu anchored beside it (hover, Enter or ArrowRight; ArrowLeft goes back). On phones the menu is a bottom sheet: full width, submenus open inline under their item, no shortcut hints; a menu taller than the screen scrolls inside the sheet. Order items by frequency: the default action first (Open), then variations (Open with), then edit actions (Rename, Copy, Cut, Paste), then destructive actions last after a separator. Destructive items are `danger`. Show the keyboard shortcut as a hint when one exists. Every right-clickable thing also opens its menu from the keyboard (ContextMenu key, Shift+F10).

## Bottom sheets

On a phone, anything that rises from the bottom closes by swiping it down: menus, Open with, system questions, window sheets, an app's own sheet (Warren's More, Ask's commands, Shopping List's item editor) and a game's stats panel over the board.

- A `Grabber` (kit) on top: a 36×4px pill at `foreground/25`, inside the sheet's top padding. Only on sheets that can be dismissed.
- `{@attach swipe_dismiss({ on_dismiss, dismissible })}` (`$lib/core/utils/swipe-dismiss`) on the sheet's own box, which must be positioned (`relative`, `absolute` or `fixed`). `on_dismiss` is the same call as its Cancel, Back and scrim tap, never a second close path.
- Touch only; the sheet follows the finger, and up it rubber-bands. Past a quarter of its height or on a flick it slides away, otherwise it springs back. With Motion off it closes without sliding.
- An inner list scrolls first: the swipe only starts with the scroller at its top. Nothing inside a sheet should need a downward drag of its own (sliders are exempt).
- `dismissible: false` with a harmless Cancel (a confirm, save changes, the `sudo` question) sets `swipe_cancels`: swiping it away is Cancel, with a grabber. One whose dismissal would pick a real answer (Restore, the intro, a file conflict) keeps the gesture as feedback only: it gives a little and comes back, with no grabber.
- The Style Guide shows one under Feedback. Behaviour in depth: [mobile shell](../system/shell/mobile.md#swipe-down-to-dismiss).

## Window sheets

Questions that belong to one window's task (confirm, prompt, the file picker) are **sheets**: centred in that window on the shared scrim, the app behind them inert, the rest of the OS usable. On a phone they dock to the bottom of the window instead, rise with `animate-sheet-in` and swipe down (see Bottom sheets); system questions do the same at the bottom of the screen. Use `window.confirm` / `window.prompt` from the app context; never the browser's `confirm()` / `prompt()`.

- Confirm: a tinted icon tile, the question as the title (with the item's name in curly quotes), one line on consequences, then Cancel + the verb ("Delete"). `danger` makes the verb red and focuses Cancel.
- File picker: File Explorer in a `rounded-2xl` frame with a title bar on `background-lighter` showing what's accepted, sized to the window (`min(46rem, 100cqw - 2rem)`), with a footer of the chosen path, Cancel and Open. Unacceptable files stay visible but dimmed, so the folder still looks like itself.
- Prompt: the title, a large field with the current value selected (`select_stem` for file names), inline validation under the field, then Cancel + the verb ("Create", "Rename"). A typed-name gate for a destructive action ("Type “x” to delete it") sets `danger`, so the verb is red like the confirm before it.

## Dates and times

`format_date()` and `format_datetime()` from `$lib/core/utils`: "Oct 11, 2026" and "Oct 11, 2026, 14:03". Times are 24-hour everywhere (the clock too). Don't call `toLocaleString()` directly.

## Copy

- Sentence case, plain words, no exclamation marks, no "please".
- Say what happened and what to do: "Couldn't read the file", "Nothing here is called "x"."
- Use the user's terms: "folder", not "directory"; "app", not "manifest".

## Keyboard shortcuts

- OS shortcuts use Alt+Shift (Option+Shift on macOS) for windows and Mod (Cmd/Ctrl) for launching: see [ShortcutsService](../system/services/shortcuts.md). Never bind plain Ctrl+Shift+W/T/N or Ctrl+W/T/N: the browser keeps them.
- Show keys with `Kbd` chips built by `format_keys(keys, shortcuts.mac)`: `⌘ ⌥ ⇧` on Apple devices, words elsewhere.
- An app's own shortcuts register with `window: window_id` and `category: "app"`, so they appear under "This app" in the Mod+/ cheat sheet.
