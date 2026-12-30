# DialogsService

Key `dialogs` · Depends on: `windows` · ADR: [019](../../adrs/019-system-dialogs.md) · Source: `src/lib/core/api/services/dialogs/`, `src/lib/core/components/dialogs/` · Inspector: `inspector.svelte` (ADR-020)

## Purpose

System dialogs that belong to no window. Any service or component calls `show()` with a component and gets a promise for the user's answer. One host component renders the stack above everything.

## Public API

| Member | Signature | Notes |
|--------|-----------|-------|
| `stack` | `DialogEntry[]` | `$state.raw`, replaced on every change, bottom first, system and window-bound together. `readonly` on the interface, mutable on the class |
| `system` | `DialogEntry[]` | `$derived`: entries with `window === null` and `origin === null`. What the tab's top-layer host renders |
| `for_origin(id)` | `(origin: WindowId) => DialogEntry[]` | System dialogs opened from the popped-out window `id` (see [Origin](#origin)). What its mini window's host renders |
| `for_window(id)` | `(window: WindowId) => DialogEntry[]` | Sheets bound to that window, bottom first. What `window-sheets.svelte` renders (ADR-025) |
| `menu(items, { anchor })` | `(items: MenuItem[], options: { anchor: Position }) => Promise<string \| null>` | A context menu at `anchor`: `show(ContextMenu, { items }, { anchor })`. Resolves the chosen item's `id`, `null` when dismissed |
| `show(component, props, options?)` | `<T, P extends object>(component: Component<P & DialogProps<T>>, props: P, options?: DialogOptions): Promise<T \| null>` | Resolves with what the component passes to `resolve`, or `null` when dismissed |

Types (`type.ts`):

| Type | Shape |
|------|-------|
| `DialogProps<T>` | `{ resolve(value: T \| null): void }`. The host injects it; your component declares it in its `Props` |
| `DialogOptions` | `{ anchor?: Position; dismissible?: boolean; swipe_cancels?: boolean; window?: WindowId }`. `anchor`: viewport point, e.g. the click. `dismissible` (default `true`): `false` for a question that must be answered, so Esc and outside clicks do nothing and only the dialog's own buttons close it. `swipe_cancels` (default `false`): with `dismissible: false`, a swipe down on a phone still resolves `null`, for questions whose Cancel is harmless (stable since 3.57). `window`: bind the dialog to a window as a sheet |
| `DialogEntry` | `{ id, component, props, point: Position, anchored: boolean, dismissible: boolean, window: WindowId \| null, origin: WindowId \| null, resolve(value: unknown): void }` |
| `DialogId` | `string` (uuid) |

`show()` is typed on the component's props: `P` is everything the component takes except `resolve`, and `T` is what it resolves with.

## State

`stack`, plus `system` derived from it. `stack` is `$state.raw`: `show()` replaces it with a copy plus the new entry and the entry's own `resolve` replaces it with a copy without it, so entries and their props aren't proxied. Nothing else touches it.

## Lifecycle

- `init()` starts an `$effect.root` that watches `windows.list()`: a window-bound entry whose window no longer exists resolves with `null`, like a cancel. The same effect resolves entries whose `origin` is no longer the popped-out window: their document is gone.
- `init()` also registers the close prompt (ADR-029): `windows.set_close_prompt` imports and shows `SaveChangesDialog` (lazy: boot never needs it) as a non-dismissible window sheet (title, Cancel / Don't save / Save, Save only when the app gave a `save`) and maps `null` to Cancel. `destroy()` unregisters it.
- `destroy()` disposes that watcher and resolves every open entry with `null`, top first. Each resolve splices its entry, so the host unmounts the dialogs.

## Persistence

None.

## Behaviour & invariants

### `show()`

1. Creates an entry with a fresh uuid.
2. `point = options.anchor ?? fallback_point()`, `anchored = options.anchor !== undefined`.
3. `entry.resolve(value)` finds the entry by id. Already gone → no-op. Otherwise it splices the entry and settles the promise with `value`.
4. Pushes the entry. The promise never rejects.

Because `resolve` is idempotent, a dialog that resolves a value and is then closed natively (which fires `close` → `resolve(null)`) settles once, with the value.

### Window sheets (ADR-025)

`show(..., { window: id })` pushes an entry with `window: id` and focuses that window, so a question in a background window is never answered blind. The window renders it (`components/window/window-sheets.svelte`), not the host:

- A plain element, not `<dialog>`: a native modal would go to the top layer and escape the window. The sheet layer is `absolute inset-0` inside the window's content area, on the shared `--overlay` scrim with a 2px blur, centred (`animate-pop-in`). On mobile (`kernel.platform`) it docks to the bottom instead (`items-end`, `p-2`, `animate-sheet-in`), takes `swipe_dismiss` with `on_dismiss: entry.resolve(null)` and, when dismissible or `swipe_cancels`, a `Grabber` over its top edge ([mobile shell](../shell/mobile.md#swipe-down-to-dismiss)).
- While the window has sheets, its app content is wrapped in `inert`: no clicks, focus or screen-reader access. The titlebar stays live, so the window can still be moved, minimized or closed. Closing resolves the sheets with `null`.
- On mount, focus goes to the sheet's first `[autofocus]`, else its first input or button. Only the top sheet is interactive (lower ones are `inert`).
- Esc resolves `null` if the entry is dismissible.
- Each sheet sits in a `<svelte:boundary>`: a sheet that throws while rendering resolves `null` (with a `console.warn`) instead of breaking the window. Another app's sheet (`win.request`, ADR-079) is the case it's for.

Built-in sheets, used through `WindowHandle` ([apps/app-context.md](../apps/app-context.md#windowhandle)):

| Component | Props | Resolves |
|-----------|-------|----------|
| `ConfirmDialog` | `message`, `detail?`, `confirm_label?` (default "OK"), `danger?` (red button, Cancel gets focus) | `true` / `false` |
| An app's `provides` sheet (`win.request`, ADR-079) | `input` | whatever the sheet resolves, `null` on Cancel or any failure |
| `PromptDialog` | `message`, `detail?`, `initial?`, `placeholder?`, `confirm_label?`, `validate?(value) → error \| null`, `select_stem?` (select up to the last dot), `danger?` (red confirm button; the field keeps the initial focus) | trimmed string, or `null` on Cancel/Esc |

### Context menus (ADR-025)

`MenuItem` = `MenuAction { id, label, icon?, shortcut?, danger?, disabled? }` | `MenuSubmenu { label, icon?, items }` | `MenuSeparator { separator: true }`. `shortcut` is a hint only; the menu doesn't bind keys.

`components/dialogs/context-menu.svelte` wraps `context-menu-list.svelte` (recursive, one panel per level):

- System level always: anchored dialog on the host, at the cursor, flipping at screen edges, on the shared scrim. Esc or an outside click dismisses.
- Panel: `rounded-xl bg-background-lighter p-1.5 shadow-popover`, 32px items with a duotone icon slot (kept empty when absent, so labels align), shortcut hints in mono on the right, separators as hairlines. `danger` items are `text-error` with an `error/12` highlight; disabled items are skipped by the keyboard.
- Submenus open on hover, click, Enter, Space or →, as a `position: fixed` panel anchored to the item (`anchor-name` per item, `position-area: right span-bottom`, flips inline). ← closes a submenu and returns focus to its item.
- Keyboard: ↑/↓ wrap through enabled items, Home/End, typeahead on the first letter. Keys are handled by the deepest open level only.
- First focus: the first enabled item carries `autofocus`, because `showModal()` would otherwise focus the panel itself.

Other sheets: `components/files/file-picker-dialog.svelte` (`{ kind: "file" | "directory" | "save", accept?, name?, start_path?, title? }` → path; File Explorer with a `picker` prop), `components/dialogs/conflict-dialog.svelte` (`{ name, folder }` → `"replace" | "keep_both" | "skip"`, Keep both focused) and `components/files/properties-dialog.svelte` (`{ path, kind }`: kind, size, folder contents, modified, location; resolves `true` on Close). File Explorer shows it as a window sheet, the desktop as a system dialog. The file picker, conflict and properties dialogs are imported on first use, so they stay out of the boot bundle. `components/dialogs/save-changes-dialog.svelte` (`{ title, can_save }` → `CloseChoice`) is the close guard's sheet, shown by this service's close prompt (see Lifecycle).

One more system dialog: `components/dialogs/shortcuts-dialog.svelte`, the Mod+/ cheat sheet (no props, resolves only `null`), shown by the `shortcuts sheet` command ([shortcuts](shortcuts.md#cheat-sheet)). Loaded with `shortcuts/shell-run.ts`, on first use.

Callers: File Explorer rows and background (`components/files/file-list.svelte`), desktop icons and background (`components/desktop/desktop-actions.ts`). Both also open the item menu from the keyboard with the ContextMenu key or Shift+F10.

### Origin

A system dialog (no `window` option) opened when the last pointerdown or keydown happened in the [popped-out window](extract.md)'s mini window (`extract.input_inside`) gets `origin` set to that window. Not `document.hasFocus()`: headless Chrome reports both documents focused, so a taskbar menu in the tab landed in the mini window. It renders in the mini window's host and stays out of `system`. Everything else gets `origin: null`. The service looks `extract` up through the kernel at call time: it's desktop only and depends on windows, so it can't be a dependency. No call site passes anything (ADR-043).

### Fallback point

Computed once, at `show()` time, and never updated:

0. With an `origin`, the centre of the mini window's viewport.
1. Centre of the focused window's element (`document.querySelector('[data-window-id="…"]')`).
2. Else the centre of `windows.container.element`.
3. Else the viewport centre (`innerWidth / 2`, `innerHeight / 2`).

The service reads the DOM directly here; it's the only DOM query in a service.

### Host: `dialogs-host.svelte`

Each shell mounts one: `desktop-shell.svelte` after its grid, and `window-mini.svelte` one inside a popped-out window's mini window with `origin` (it renders `for_origin(origin)` instead of `system`) and `view` (the mini window, for the pointer listeners below), `mobile-shell.svelte` with `anchored="sheet"` (ADR-016 apps pass), and `solo-shell.svelte` (ADR-047) with `sheet` on mobile, `dropdown` on desktop. With `sheet`, anchored entries (menus, Open with) skip anchoring: the `<dialog>` sits at `inset-x-0 bottom-0`, full width, with `animate-sheet-in`, and the component gets `sheet: true` (ContextMenuList: full-width `rounded-t-2xl`, padded by the bottom safe area, submenus expand inline below their item, no shortcut hints; OpenWithDialog: the same surface, both with `pt-5` for the grabber). A sheet is at most `100dvh` minus 2rem and the top safe area: a longer menu, or one with a submenu open, scrolls inside, under a strip that keeps the grabber in place; swiping down closes it from the top of the list, or by the grabber wherever the list is. Unanchored dialogs dock to the bottom too, as cards: `inset-x-0 bottom-0 mx-auto w-fit`, 0.5rem plus the bottom safe area above the edge, `animate-sheet-in`, no anchoring. In `sheet` mode every `<dialog>` takes `swipe_dismiss` ([Bottom sheets](../../design/patterns.md#bottom-sheets)) with `on_dismiss: entry.resolve(null)`, the same call as Esc and Back, and a dismissible one gets a `Grabber` laid over its top edge; a non-dismissible one only rubber-bands. For each entry:

- A `fixed`, 0×0, `pointer-events-none` div at `point`, with `anchor-name: --dialog-{id}`.
- A native `<dialog>`, opened with `showModal()` by an attachment. The attachment's cleanup calls `close()` if it's still open. A dialog that appears while a pointer button is held (the host tracks `pointerdown`/`pointerup`/`pointercancel` on its `view`, `window` by default, capture) waits for the release, then opens a task later: a right-click's `contextmenu` fires mid-press, and a menu that flips above the pointer (anchored near the bottom, like the taskbar's) would get that release outside itself and light-dismiss at once. Mobile long press already opens on release.
  - `closedby="any"` when `entry.dismissible`, `closedby="none"` otherwise. A non-dismissible dialog also `preventDefault()`s `cancel`, so Esc can't close it.
  - `onclose` → `entry.resolve(null)`. For a dismissible dialog, Esc and outside click both end up here.
  - `position-anchor: --dialog-{id}`.
  - Anchored: `position-area: bottom span-right`, `position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline`. A dropdown below-right of the point that flips at the viewport edges.
  - Unanchored: `position-area: span-all` with `place-self: anchor-center`, centred on the fallback point. The fallback point is the focused window's or the window container's centre, off the screen's centre by the taskbar or nav bar, so a tall dialog would run off an edge; spanning the screen lets `anchor-center` shift it back on. Margins of 1rem plus the top and bottom safe areas keep it clear of the edges and a phone's status bar. Tall dialogs cap their height at `100dvh` minus 2rem and both safe areas.
  - The `<dialog>` itself is unstyled (transparent, no padding, no border). The `::backdrop` is the shared scrim `--overlay` (the `desktop` colour at 60%, defined on `html` in `app.css`) for every dialog; unanchored ones (centred questions) also blur it 2px. The component draws its own surface and must give it one (floating layers use `bg-background-lighter`, see [docs/design/patterns.md](../../design/patterns.md#dialogs-and-menus)) and its own entrance (`animate-pop-in`).
- Renders `<entry.component {...entry.props} resolve={entry.resolve} />`.

What the platform gives for free: the top layer (above every window and toast), modality, focus trap and return, Esc, outside-click dismissal, and stacking. Stacked dialogs are separate modal dialogs; an outside click closes the topmost only, and the click does not reach what's underneath.

### First consumer: `OpenWithDialog`

`src/lib/core/components/dialogs/open-with-dialog.svelte`, shown by `AppsService.open()` when several apps tie for a file ([file-associations.md](../apps/file-associations.md#the-open-with-dropdown)).

| Prop | Type | |
|------|------|-|
| `file_name` | `string` | Overline header: "Open {file_name} with" |
| `extension` | `string` | `""` hides the "Always use" checkbox |
| `apps` | `AppManifest[]` | One 36px `menuitem` button per app: icon in a small tile + name, on a `bg-background-lighter` menu |
| `resolve` | `DialogProps<OpenWithChoice>["resolve"]` | |

Resolves `OpenWithChoice = { app_id: AppId; always: boolean }` (exported from the component's module script). Shown dismissible. The first app button gets `autofocus`. ArrowUp/ArrowDown cycle the buttons; from the checkbox, ArrowDown goes to the first app and ArrowUp to the last. Enter or a click picks.

### Second consumer: `RestoreSessionDialog`

`src/lib/core/components/dialogs/restore-session-dialog.svelte`, shown by [SessionService](session.md) at boot when a saved session has windows, with `dismissible: false`. Unanchored, so centred on the fallback point. It's requested during `init()`, before mount, and renders once the host mounts. The fallback point is computed at `show()` time, when there's no window and no measured container yet, so it's the viewport centre.

| Prop | Type | |
|------|------|-|
| `apps` | `(AppManifest \| null)[]` | One per saved window, oldest first; `null` for an app that no longer exists |
| `resolve` | `DialogProps<boolean>["resolve"]` | |

A `rounded-2xl bg-background-lighter` card: a tinted `primary` icon tile, "Pick up where you left off?", the window count, the known apps (icon + name) in a recessed `background-darker` list, "+N from apps that no longer exist", then **Start fresh** (quiet, `false`) and **Restore windows** (primary, `true`, autofocused). Esc and outside clicks do nothing: the user has to pick one. It only resolves `null` if DialogsService is destroyed first.

### Third consumer: `IntroDialog`

`src/lib/core/components/intro/intro-dialog.svelte`, shown by [VersionService](version.md#release-notes-and-introduction) on first boot and from Settings › About, with `dismissible: false`. It resolves `true` from Skip or the last page. Its root is `fixed inset-0`, so it covers the viewport wherever the host centres it (on replay the fallback point is the focused window's centre); its opaque `desktop` colour hides the scrim.

## Divergence from ADR

- ADR-019 sketches `show<T>(component: Component<DialogProps<T>>, props: object, …)`. The code types `props` against the component (`P`), so wrong props don't compile.
- ADR-019 and ADR-025 centre questions and window sheets. On the mobile shell both dock to the bottom and swipe down to dismiss (revisions 2026-10-22).

## Shell

Contributes no commands.

## Known gaps

- Menus use the full scrim like every dialog; a lighter treatment for menus may read better.
- Two `show()` calls in a row stack two modals; there's no queueing or dedup (two quick `open()` calls on ambiguous files show two choosers).
