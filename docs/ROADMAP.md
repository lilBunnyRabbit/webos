# WebOS Implementation Roadmap

Tracks what needs to be done, priority, and links to relevant ADRs/brainstorm sessions.

**Legend:** `[ ]` not started | `[-]` in progress | `[x]` done

---

## Order

Agreed with the owner on 2026-10-12 ([brainstorm](brainstorm/2026-10-12_roadmap-order.md)). Work top to bottom. Small apps (Text Editor first, then Markdown Viewer, Calculator, games) go between blocks as visible releases. ADRs from February predate the Svelte rewrite: re-check each against the code when its block starts.

**Next (owner, 2026-10-21): App store.** Designed 2026-10-26 as [ADR-077](adrs/077-app-store.md): installed = cached, a build catalogue so boot follows installed apps only, app updates without an OS reload. Three stages, each its own release; all three stages are done (2026-10-27), and an app-only deploy leaves `sw.js` alone since the release moved out of the bundle (2026-10-27).

1. [x] **Foundations**
   - [x] Testing ([ADR-027](adrs/027-testing.md)): Vitest, unit + browser projects, CI gate on unit; helpers, opfs, revisions, DirectoryHandler, VersionService and SessionService through `boot_test_kernel`
   - [x] Error boundaries: a crashing app shows an error in its window, not a dead OS (`<svelte:boundary>` in `window-content.svelte`)
   - [x] Mobile groundwork only (ADR-016): `kernel.platform`, `WindowsService` / `DesktopWindowsService` split. Done 2026-10-12. Was: platform detection and the `IWindowsService` interface extraction. The mobile shell stays in block 8
2. [x] **Shortcuts service** (ADR-012, ADR-017, [brainstorm](brainstorm/2026-10-12_shortcuts.md)). Alt+Shift window keys, Mod+K launcher, Mod+/ cheat sheet, `ui` service (ADR-028). Not built: remapping. Reopen closed window landed in block 3 as Alt+Shift+T
3. [x] **Notification center + system tray** (ADR-006, [brainstorm](brainstorm/2026-10-12_notification-center.md)): done 2026-10-12 (tray button + panel, mobile list in the switcher, toasts follow the tray, history cap 50, Alt+Shift+N). Then **window polish** (ADR-014, [brainstorm](brainstorm/2026-10-12_window-polish.md)): done 2026-10-12 (remembered frames per app, cascade from the app's window, open/close/minimize/maximize motion, focus on open, Alt+Shift+T reopen)
4. [x] **Tasks service** (ADR-013): parked 2026-10-12 ([brainstorm](brainstorm/2026-10-12_tasks-parked.md)), built 2026-10-16 with Archive and PDF Tools as its first consumers ([brainstorm](brainstorm/2026-10-15_tasks-service.md))
5. [x] **Shell + Terminal + Command palette** (ADR-033, supersedes ADR-007): decided 2026-10-14 ([brainstorm](brainstorm/2026-10-14_shell-terminal.md)). Structured-value pipes, service `shell()` hook, Tab completion, Mod+K `>` mode, shortcuts run commands
6. [-] **Desktop** (ADR-011): multi-select shared with File Explorer done 2026-10-12 ([brainstorm](brainstorm/2026-10-12_multi-select.md)); wallpaper and Sort by done 2026-10-13 ([brainstorm](brainstorm/2026-10-13_desktop-theming.md)). **Theming** (ADR-015): corners, shadows, text size, motion off and `.webos-theme` export/import done 2026-10-16; UI and code font (built-in Burrow or a font file, Font Maker families) done 2026-10-21 ([brainstorm](brainstorm/2026-10-21_app-font.md))
7. [-] **Deep linking + share** (ADR-010, [brainstorm](brainstorm/2026-10-14_deep-linking.md)): app links and titlebar Copy link done 2026-10-14. Solo links (one app alone) done 2026-10-18 (ADR-047). File links, workspace, demo presets and mobile share deferred: almost every app's props are an OPFS path the receiving machine doesn't have
8. [x] **Mobile shell** (ADR-016), pulled forward by the owner on 2026-10-12 ([brainstorm](brainstorm/2026-10-12_mobile-shell.md)). Core shell and apps pass done; OS back gesture done 2026-10-14 ([brainstorm](brainstorm/2026-10-14_os-back.md)): `ui.back()` plus a history guard, desktop too

**Parked** (no consumer or nothing breaks without it; revisit only on demand): single-instance apps (ADR-014 revision), `get_state` / `kernel.swap`, WindowHandle status bar (the kit `StatusBar` covers it), theme sharing via URL, Shadow DOM isolation.

---

## P0 — Core Infrastructure

### Files Service Overhaul
- **ADR:** [ADR-005](adrs/005-files-service.md)
- **Status:** In Progress
- [x] Redesign FilesService API (pure functions in opfs.ts, service + DirectoryHandler)
- [x] File CRUD operations (create, read, write, delete)
- [x] Directory CRUD operations (create, list, delete recursive)
- [x] Copy and move operations
- [x] Storage estimate API (`navigator.storage.estimate()`)
- [x] Upload from local filesystem
- [x] Download to local filesystem
- [x] `exists()` check
- [x] `format_bytes()` utility (moved to general utils `$lib/core/utils`)
- [x] Directory size calculation (recursive)
- [x] File explorer: status bar (item count + storage usage)
- [x] File explorer: create folder button
- [x] File explorer: upload button
- [x] Path-string identity system (segments[] + derived path string)
- [x] Multi-window sync: each `DirectoryHandler` watches its folder's and ancestors' `files.revision()` (ADR-021); a gone folder sends the explorer to the nearest parent ([brainstorm](brainstorm/2026-10-12_explorer-sync.md))
- [ ] Cross-tab file sync: FileSystemObserver vs BroadcastChannel relay (brainstorm first)
  - [ ] App data files (`json_file`) announce changes to other tabs, so an app open in one tab sees what another tab's scheduler leader or `on_fire` handler wrote (owner, 2026-10-21; [scheduler brainstorm](brainstorm/2026-10-21_background-scheduler.md))
  - [ ] App Store in a long-lived tab: it keeps the full catalogue for the session, so apps a later deploy adds show only after a reload (owner, 2026-10-27: fix all tab issues together; [ADR-077](adrs/077-app-store.md))
- [x] File explorer: open files in apps (see File Associations, ADR-018)
- [x] Context menus, window sheets and clipboard ([ADR-025](adrs/025-menus-sheets-clipboard.md)):
  - [x] Window-scoped dialogs + confirm/prompt sheets
  - [x] `dialogs.menu` + ContextMenu (File Explorer, desktop)
  - [x] Rename, delete, properties, Open with
  - [x] ClipboardService: copy/cut/paste with conflict sheet
  - [x] File picker sheet (`pick_file` / `pick_directory`)
- [x] File search/filter (case-insensitive substring)
- [x] File explorer errors surfaced as notifications
- [x] Auto-rename on every name clash: upload, copy, move, new file, new folder (`name (1).ext`)
- [x] Multi-select: Ctrl/Shift+Click, marquee, Ctrl+A; bulk copy/cut/delete/open. Same selection helper as the desktop (ADR-011 revision)
- [x] Drag-and-drop file operations: drag onto a folder, the list, the desktop or another Explorer window to move; clashes keep both (`files.move_paths`)
- [x] Drop real files and folders from the OS onto the list, a folder row or the desktop (`files.import_entries`, 2026-10-12)
- [ ] Touch selection mode on mobile; arrow-key selection
- [x] Back/forward navigation buttons (Forward 2026-10-16)

### Service Lifecycle Hooks
- **ADR:** [ADR-002](adrs/002-service-lifecycle.md)
- **Status:** Done, except swap (2026-10-10)
- [x] `init()` / `destroy()` on services (side effects moved out of constructors)
- [x] Kernel bootstrap sequence with lifecycle (dependency order, awaited init, `pagehide` shutdown)
- [x] Service inspectors + Kernel app redesign: per-service basic/detailed views, expand all, persisted ([ADR-020](adrs/020-service-inspectors.md))
- [x] Settings persisted, versioned (now `/etc/settings.json`, ADR-021 revision)
- [ ] `get_state()` / `set_state()` + `kernel.swap()`: parked. Session persistence shipped without it; no consumer

### App Context System
- **ADR:** [ADR-003](adrs/003-app-context.md)
- **Status:** Core done
- [x] `get_app_context()` / `set_app_context()` via Svelte context
- [x] WindowHandle core: reactive state + controls (no `on()` events, owner decision)
- [x] StorageHandle (localStorage scoped to app, optional zod validation)
- [x] App data (ADR-035, 2026-10-14): `storage.file()` JSON cells in `/var/lib/apps/{id}/`, replacing the parked AppDataHandle
- [x] `WindowHandle.is_visible`, `notify({ system })`, `print_html`, game kit (`$lib/core/games`, now `$kit/games`: Stopwatch, play time, daily seeds) (ADR-035)
- [x] App storage in OPFS, WebOS 4.0.0 ([ADR-094](adrs/094-app-storage-opfs.md), [brainstorm](brainstorm/2026-11-05_app-storage-opfs.md)): every app's localStorage keys copied into `/var/lib/apps/{id}/storage.json` at boot, `storage.get`/`set`/`persisted`/`remove` and the deprecated manifest fields removed
- [x] Device-first files ([ADR-104](adrs/104-device-first-files.md), [brainstorm](brainstorm/2026-12-30_device-first-files.md))
  - [x] `OpenButton` and `DownloadButton`, `download` and `upload` in the shell, every Image Tools section, no results left in `/tmp`, WebOS 4.26.0
  - [x] PDF Tools, Format Lab, Metadata, Icon Pack, SVG Workbench, QR Reader, QR Studio, Video Tools, Birdseye, GIF Player, Doc Scan, Markdown to PDF, Font Viewer; one encode per video, WebOS 4.27.0
  - [x] The system viewers, Settings (fonts, themes, wallpaper), Archive, Hex Viewer, Dev Tools, Diff, Link Preview, Speed Reader, Ask, Music Visualizer, Recorder, Soundboard, Jigsaw, Doodlehop, Cards, Web App, Glimpse, Shopping List, P2P Transfer and Motion Watch, WebOS 4.29.0
  - [x] Document apps: Download and From device, exports download first, WebOS 4.28.0
- [x] Save to this device, WebOS 4.1.0 ([ADR-095](adrs/095-save-to-device.md), [brainstorm](brainstorm/2026-11-06_save-to-device.md)): "This device…" in the save picker, native Save dialog or a download, every app with Save as
- [x] WindowHandle: `set_title` + `set_dirty` close guard (ADR-029, 2026-10-12); `set_icon` not built
- [x] WindowHandle: overlays (`pick_file`, `pick_directory`, `pick_save`, `confirm`, `prompt`; ADR-025)
- [ ] WindowHandle: status bar (parked: the kit `StatusBar` covers apps)
- [ ] WindowHandle: taskbar `request_attention` / `set_badge`

---

## P1 — Essential UX

### App author highlights
- **Status:** Done 2026-10-16 ([ADR-038](adrs/038-app-announcements.md#app-authors)): manifest `authors`, owner by default, in the App Library, the announcement, Settings › About › Credits and `app info` / `app list`
- [x] Credit an app's author (and later contributors) where the app is shown: App Library details, the new-app announcement, maybe About. Needs an ADR: where the author lives (manifest field vs changelog), what it holds (name, GitHub handle, link), and whether OS apps show the owner

### Feedback and issue forms
- [-] Issue forms by flow kind (2026-12-20): New app, App feature, App bug, OS feature, OS bug, Question or other in `.github/ISSUE_TEMPLATE/`; the app forms' App dropdown is generated (`bun run issue-forms`, a unit test fails when it's stale); Settings › About › Feedback opens the OS forms and the app proposal
- [ ] Settings › Feedback rework for the new forms, a per-app "Report a problem" in the window menu (app bug form with the app picked), and a `config.yml` chooser (blank issues off, links to the docs and Discord)

### Showcasing features to new users
- [x] Done as [ADR-041](adrs/041-getting-started.md) ([brainstorm](brainstorm/2026-10-16_installed-apps-and-showcasing.md)): Getting started system app with Try it cards and `tour [topic]`, sample files on first boot, highlights for ~10 flagship apps. Originally: brainstorm how new users discover what WebOS can do: the shell and palette, shortcuts, tasks, widgets, file associations, deep links, backup and the apps. Ideas to weigh: a richer intro tour, contextual tips the first time a feature is near, a "Getting started" app or desktop widget, feature highlights per app (the manifest `highlights`), sample files on first boot, a demo deep link. Ties into Installed apps (starter set) and the new-app announcements

### Installed apps
- [x] Done as [ADR-040](adrs/040-installed-apps.md) ([brainstorm](brainstorm/2026-10-16_installed-apps-and-showcasing.md)): installed set in `/var/lib/apps/installed.json`, gated shell, implicit installs from the UI, uninstall with optional data delete, system apps plus the interests picked in the intro on first boot, a one-time tidy of unused apps on older devices. Originally: install model instead of showing every app: App Library is the store (Get / Open), the start menu, launcher, desktop and mobile drawer show installed apps only, and search covers everything (installed first, then a "Not installed" group with Get). First boot installs a starter set, maybe picked in the intro by interest. Opening a file, a deep link, `app launch` or an announcement's Open installs silently. Not gamified unlocking: gating tools reads as a bug. Needs an ADR. Open questions:
  - existing users migrate with everything installed
  - uninstall: hide only, or also remove data
  - where the list persists (`/etc/apps.json` vs settings)
  - whether shell commands of uninstalled apps still run, and whether widgets follow install
  - whether pinned + recent + "All apps" in the start menu is enough instead (lighter, no new state)

### Design System
- **Status:** Done (2026-10-11, ADR-024, [docs/design](design/README.md)). Follows the [lilBunnyRabbit brand](https://lilbunnyrabbit.github.io/brand/)
- [x] Brand palettes (Brand Dark default, Brand Light) + extended tokens (tertiary, cottontail, states)
- [x] Brand fonts (Inter, Hack), self-hosted
- [x] Logo components (mark, lockup, badge) + placements, favicon/PWA icons, boot splash
- [x] Tailwind default palette disabled (only theme tokens compile)
- [x] Window chrome design (ADR-024)
- [x] Typography and spacing (docs/design/foundations.md)
- [x] UI kit: buttons, inputs, select, switch, segmented, sections, toolbar, status bar (ADR-024)
- [x] Surface ladder tokens per theme, elevation, motion (ADR-024)
- [ ] Soft surfaces (ADR-068, [brainstorm](brainstorm/2026-10-23_soft-surfaces.md)): built in full, rejected 2026-10-24, kept on branch `soft-surfaces`
- [x] Theme derivation fixes found by the Soft judges (2026-10-24, 3.61.1, ADR-068 revision): monotonic shade ladder with saved themes re-derived, `color-scheme` by text polarity
- [x] AI mark on app icons (2026-10-21, [brainstorm](brainstorm/2026-10-21_ai-icon-mark.md)): `ai_icon` in the app kit puts a `primary` sparkle in the top-right corner of Ask, Unsaid, Doodlehop and Alibi, the apps that need on-device AI to work

### Window Enhancements
- **ADR:** [ADR-014](adrs/014-window-enhancements.md)
- **Status:** Done (2026-10-12), single-instance parked
- [ ] Single-instance app flag in manifest: parked, nothing breaks without it ([brainstorm](brainstorm/2026-10-12_roadmap-order.md))
- [x] Window open/close/minimize/maximize animations (Svelte transitions + View Transitions)
- [x] Window placement: remembered frame per app, cascade from the app's frontmost window, centred first open (replaces plain cascading)
- [x] Reopen last closed window (Alt+Shift+T; Ctrl+Shift+T is the browser's)
- [x] Taskbar clock / date-time display
- [x] Immersive windows: full screen without the title bar, nav bar or browser bars; exit button with `--immersive-inset-*`, F11 / `win immersive`, window menus, play2d games' ⤢ (2026-11-08, [ADR-101](adrs/101-immersive-windows.md), [brainstorm](brainstorm/2026-11-08_immersive-windows.md))

### Window API Expansion
- **Brainstorm:** [2026-01-31 Window API & Actions](brainstorm/2026-01-31_window-api-actions.md)
- **Status:** Overlays done (ADR-025)
- [-] Expanded WindowHandle (`set_title` done; set_icon, request_attention, set_badge open; the manifest `badge` may cover set_badge)
- [x] Window overlays: file picker, confirm, prompt (promise-based; window sheets, ADR-025)
- [x] App sheets: an app lends a sheet through `provides`, another opens it over its own window with `win.request("app-id::kind")`, null on any failure; `app provides` lists them (2026-10-27, [ADR-079](adrs/079-app-sheets.md), [brainstorm](brainstorm/2026-10-27_doc-scan-and-app-sheets.md))
- Window status bar: parked, the kit `StatusBar` covers it (see Parked)

### Session Persistence
- **ADRs:** [ADR-021](adrs/021-file-system-hierarchy.md) (hierarchy), [ADR-022](adrs/022-desktop-folder.md) (desktop folder), [ADR-023](adrs/023-session-persistence.md) (session; supersedes ADR-014 §Session Persistence)
- **Brainstorm:** [2026-10-11 Session persistence](brainstorm/2026-10-11_session-persistence.md), [2026-01-24 Lifecycles & Persistence](brainstorm/2026-01-24_lifecycles-persistence.md)
- **Status:** Done (2026-10-11); settings also moved to `/etc/settings.json`
- [x] File system hierarchy: `/home`, `/etc`, `/var`, `/tmp`, one-time migration, native moves, per-directory revision (ADR-021)
- [x] Desktop folder `/home/Desktop` with `.desktop` shortcuts, positions in `/var/lib/desktop/layout.json` (ADR-022)
- [x] SessionService: `/var/lib/session/session.json`, reactive save, restore dialog, `windows.restore` (ADR-023)
- [x] Closed window stack (reopen last 10, SessionService, 2026-10-12)

### Notifications Service
- **ADR:** [ADR-006](adrs/006-notifications-service.md)
- **Brainstorm:** [2026-01-31 Window API & Actions](brainstorm/2026-01-31_window-api-actions.md)
- **Status:** Done (2026-10-12)
- [x] NotificationsService (notify, update, dismiss, hide_toast, mark_read)
- [x] Toast area UI (corner nearest the tray; no setting, ADR-006 revision)
- [x] Notification center panel (tray popover; switcher on mobile)
- [x] Unread badge on the tray (dot on the mobile running-apps button)
- [x] Progress notification type (determinate/indeterminate)

### App Props Validation
- **ADR:** [ADR-008](adrs/008-app-props-validation.md)
- **Brainstorm:** [2026-01-31 App Props Validation](brainstorm/2026-01-31_app-props-validation.md)
- **Status:** Done (2026-10-11)
- [x] Install zod (added with ADR-003)
- [x] Add `props` schema field to AppManifest / AppConfig
- [x] Update `define_app` to infer TProps from schema
- [x] Add validation in `AppsService.launch()`
- [x] Update example app to use schema + handle undefined props

### Desktop Enhancements
- **ADR:** [ADR-011](adrs/011-desktop-enhancements.md)
- **Status:** Context menu done (ADR-025)
- [x] Desktop icon multi-selection (marquee, Ctrl+Click, Shift+Click, Ctrl+A), group drag keeping its shape, drop into folders (2026-10-12)
- [x] Desktop context menu (right-click on background and icons; ADR-025)
- [x] Desktop wallpapers: token presets and a user image with fit, dim and blur, on the desktop and the phone home (2026-10-13). No free colour or gradient pickers (brand)
- [x] Live wallpapers (ADR-057, 2026-10-21): a lazy registry of OS built-ins with a background layer and an overlay above windows, desktop only; the first is Pew Pew (LaxDOTexe's idea): grid-dot turrets firing at the cursor, shield and follow modes, three paces, optional synth sound. App-contributed wallpapers deferred
- [x] Pew Pew damage (idea from LaxDOTexe) (ADR-057 revision, 2026-10-21): an option where shield hits chip jagged bites out of windows and widgets, digging toward the cursor; Repair everything in its settings, memory only. Rabbit-worker repair and per-window Repair deferred
- [x] Pew Pew Dodge (idea from LaxDOTexe) (ADR-057 revision, 2026-10-21): a third mode where the bolts fly over windows and a corner clock counts how long the cursor lasts unhit, only while it's on the page; a hit resets it, and the best time is kept in `/var/lib/desktop/pew.json`. Game Hub card deferred
- [x] Icon auto-arrange: one-shot Sort by Name, Kind, Date modified (2026-10-13)
- [ ] Desktop icon settings (size, labels, grid spacing)

### Taskbar Enhancements
- **ADR:** [ADR-014](adrs/014-window-enhancements.md), [ADR-015](adrs/015-customization-theming.md)
- **Status:** In progress
- [x] System tray area (notifications; a tasks indicator before it, ADR-013)
- [-] Context menus for taskbar items: window items have Pin to taskbar / Unpin and Close window; quick launch icons have Open, New window, Unpin (ADR-042)
- [x] Window grouping by app (2026-10-16, [brainstorm](brainstorm/2026-10-16_taskbar-polish.md)): one button per app with a count, click lists the windows, right-click Close all. Quick launch stays separate; merging them is next
- [x] Quick launch area ([ADR-042](adrs/042-quick-launch.md)): pinned apps between Start and the windows, focus-else-launch, drag to pin, reorder (icons slide apart) and drag off to unpin, `taskbar pin|unpin|list`
- [x] Taskbar auto-hide (2026-10-16): overlays the screen, CSS reveal on hover/focus/popover, drag reveals, `taskbar autohide`. Reveal on `request_attention` waits on that API
- [x] Taskbar size options (2026-10-16): small/medium/large via `--taskbar-item`, `taskbar size`; `taskbar position` too
- [x] Recent apps (LaxDOTexe, 2026-10-20, [brainstorm](brainstorm/2026-10-20_recent-apps.md)): `apps.recent` (user apps, newest first, max 16) in `/var/lib/apps/recent.json`, a paged Recent row atop the start menu and mobile app drawer, Clear recent, `app recent [--clear]`
- [x] Favourite apps (idea from LaxDOTexe, 2026-10-28, [ADR-083](adrs/083-favourite-apps.md)): `apps.favourites` in `/var/lib/apps/favourites.json`, a Favourites section atop the start menu (drag or Alt+arrows to reorder) and the mobile app list (hold and drag), Add to / Remove from favourites in the app menus, an App Store Favourites filter and a star on the app page
- [x] App search in plain sentences (2026-10-22, [brainstorm](brainstorm/2026-10-22_app-search.md)): the strict search stays first; a lazy weighted ranker (stop words, stemming, name/keywords/description/pitch weights, rare words count more, joined words) adds a Related group in the start menu, mobile app drawer and App Library; an AI suggests row from Gemini Nano keywords on desktop; App Library keeps relevance order while searching; `app find` for the shell and Ask
- [x] Taskbar clock seconds (2026-10-20): Settings › Taskbar › Clock, `taskbar seconds on|off`, off by default
- [x] Drag and drop apps to pin (owner, 2026-10-16; [ADR-042](adrs/042-quick-launch.md)): start menu tiles and App Library cards drag onto the desktop (pins at that cell) or the quick launch; mobile keeps its menus
- [x] Show desktop: a sliver at the far end of the taskbar and Alt+Shift+D (`win desktop`) minimize every visible window; again brings back only those, until another window is focused (2026-10-15, [brainstorm](brainstorm/2026-10-15_show-desktop.md)). Mobile: goes home

---

## P2 — Power Features

### Shell Service
- **ADR:** [ADR-033](adrs/033-shell.md) (supersedes [ADR-007](adrs/007-shell-service.md))
- **Brainstorm:** [2026-10-14 Shell, terminal and palette](brainstorm/2026-10-14_shell-terminal.md), [2026-01-31 Terminal & Shell Design](brainstorm/2026-01-31_terminal-shell-design.md)
- **Status:** Done except deferred items (2026-10-14)
- [x] ShellService: reactive registry from each service's `shell()` hook (commands, completers, value types)
- [x] Parser: quotes, longest-prefix command ids, positionals, flags, zod coercion and validation
- [x] Structured values and pipes; verbs `where sort select first last count get`
- [x] Streaming runs with AbortSignal (Ctrl+C, window close)
- [x] ShellSession (cwd, entries); shared history in `/var/lib/shell/history`
- [x] Completion by arg kind with per-arg override
- [x] `sudo` (system dialog) for writes to system folders
- [x] Service commands: files, windows, apps, settings, notifications, clipboard, version, router, kernel
- [ ] Background jobs (`&`, `jobs`, `kill`), likely with Tasks (ADR-013): waiting on a use case
- [-] App-registered commands: global ones via `define_app({ shell })` (ADR-034, Quick Notes first); window-scoped via app context later, then app shortcuts become commands too
- [ ] `where` expression language (OR, grouping)
- [ ] Language beyond pipes (variables, globs, chaining, scripts): waiting on a use case

### Terminal App
- **ADR:** [ADR-033](adrs/033-shell.md)
- **Status:** Done (2026-10-14)
- [x] Terminal system app (`/src/lib/apps/system/terminal/`), one session per window
- [x] Rich value rendering (tables, clickable values); custom per-type `render` components not used yet
- [x] fish-style completion: ghost text, Tab popup
- [x] cwd and scrollback restored with the session (`storage.window()`)
- [x] Mobile key row (Tab, Esc, Ctrl, arrows, `|`, `~`, `/`)

### Command Palette
- **ADR:** [ADR-033](adrs/033-shell.md)
- **Status:** Done (2026-10-14)
- [x] Mod+K launcher `>` mode: commands with completion, inline results, "Open in Terminal"
- [x] OS shortcuts run commands (KeyShortcut `command` or `run`)

### Shortcuts Service
- **ADR:** [ADR-012](adrs/012-shortcuts-service.md), [ADR-017](adrs/017-keyboard-shortcuts-strategy.md)
- **Status:** Done (2026-10-12, Order block 2)
- [x] Global and window-scoped shortcuts (no separate app scope)
- [x] Default OS shortcuts: Alt+Shift window keys, Mod+K, Mod+/
- [ ] Conflict detection (only a console warning; newer wins)
- [ ] Customizable shortcuts in Settings
- [x] Shortcut cheat sheet (Mod+/)
- [x] OS detection (Windows vs Mac modifier display)

### Tasks Service & Task Manager
- **ADR:** [ADR-013](adrs/013-tasks-service.md) · [brainstorm](brainstorm/2026-10-15_tasks-service.md)
- **Status:** Done (2026-10-16), on task-manager 1.0.1
- [x] TasksService wrapping `@lilbunnyrabbit/task-manager`: one manager per run, cancel through an `AbortController` per job. Archive and PDF Tools run on it
- [x] Task lifecycle (run, cancel, retry, remove, clear)
- [x] Progress tracking (the package's `setProgress`, plus a message line)
- [ ] Retry configuration (fixed/exponential backoff): manual retry only; no consumer needs backoff yet
- [x] Tasks section in Activity Monitor (progress bars, Cancel, Retry, Remove, Clear finished); no separate Task Manager app (ADR-013 revision)
- [x] Taskbar indicator for running tasks (count from two); on mobile a line in the notification center
- [x] Notification integration: a progress toast with Cancel that becomes done, failed or cancelled
- [x] Shell: `task list`, `task cancel`, `task retry`, `task clear`
- [ ] Keyboard shortcut: owner said none for now

### Background Apps
- **ADR:** [ADR-081](adrs/081-background-apps.md) · [brainstorm](brainstorm/2026-10-27_motion-watch.md)
- [x] BackgroundService (2026-10-27): an app's `background` module runs with no window, one job per app per browser (Web Lock, never stolen), status in every tab, windows as views, `ctx.spawn` workers listed under their job, Resume toast after a reload, taskbar indicator, Activity Monitor › Background, `bg ls` and `bg stop`. The worker helper `spawn`/`serve` (core, re-exported by the kit) carries the codecs pool and Warren's speller
- [x] PDF Tools as task groups: a task per page, part, PDF or image, then a write step
- [x] Image Tools batches as a task group (Convert, Fit, Squash run as task groups)
- [x] Backup create and restore as tasks (owner, 2026-10-16; [ADR-037 revision](adrs/037-backups.md), [brainstorm](brainstorm/2026-10-16_backup-as-tasks.md)): create is a task per area, then Save to device; restore unpacks each area into `/tmp/restore` (cancellable, nothing changed), then replaces and reloads (ignores Cancel)

### URL Deep Linking & Share System
- **ADR:** [ADR-010](adrs/010-url-deep-linking.md)
- **Status:** Partial (app links 2026-10-14, solo links 2026-10-18)
- [x] RouterService: `#/app/{id}` after the Restore answer, hash cleared after
- [ ] `#/file/{path}`, `#/demo/{name}` (deferred: paths don't exist on the receiving machine)
- [x] App links with query param props (JSON per value, validated via zod; bad links open nothing)
- [ ] Workspace state save/restore via URL
- [x] Isolated app open (2026-10-18, [ADR-047](adrs/047-solo-app-open.md), [brainstorm](brainstorm/2026-10-18_isolated-app-open.md)): `#/solo/{id}?{props}` opens one app full page on any platform; every service boots, `apps` / `session` / `version` swapped for solo versions; Open WebOS opens the app link in a new tab; titlebar Copy link menu with Copy solo link, `link --solo`; Forms shares forms as solo links
- [ ] Demo presets (curated workspace configurations)
- [-] Share: titlebar Copy link menu (Copy link / Copy solo link) for apps without a `path` prop, `link [--solo]` in the shell. No dialog, no QR, no titlebar menu on mobile

### Customization & Theming
- **ADR:** [ADR-015](adrs/015-customization-theming.md)
- **Status:** In progress
- [x] Colour tokens as CSS custom properties, brand palettes as presets (see ADR-015 revision)
- [x] Theme persistence (settings blob, ADR-002)
- [-] Theme system (2026-10-16, [brainstorm](brainstorm/2026-10-13_desktop-theming.md)): Settings › Text & interface sets corners, shadow strength, text size and motion off (`appearance` in settings.json). App fonts done 2026-10-21: Settings › Text & interface › Fonts picks the UI and code font (Inter / Hack, built-in Burrow, or a family file in `/etc/fonts`) ([brainstorm](brainstorm/2026-10-21_app-font.md))
- [x] CSS custom properties for all theme values: colours, `--radius-scale`, `--shadow-strength`, `--text-scale`
- [x] Theme export/import (2026-10-16): `.webos-theme` file in Documents from a saved theme's menu; opening one previews and imports it in Settings
- [ ] Theme sharing via URL
- [x] Settings redesign (2026-10-21, [brainstorm](brainstorm/2026-10-21_settings-redesign.md)): macOS-style panes in a grouped sidebar (Appearance split into Theme, Wallpaper, Text & interface, Taskbar), Create a theme and Edit colours as Theme subpages, search that opens the page and rings the row, `settings [setting]` and `?setting=` links, Reset moved to Backup & reset with a confirm, Related links; the kit `SideNav` drill-in mode for narrow windows and phones (also Style Guide and Activity Monitor)
- [x] Random theme generator (owner, 2026-10-16; ADR-015 revisions): first as Shuffle, then (same day, [brainstorm](brainstorm/2026-10-16_theme-generator.md)) a Generate panel in Appearance: mode, harmony, vibrance, contrast, a lock per base colour, preview, the last 3 generations, saved themes in "Your themes" with rename and delete; `theme random` on the same generator, `theme save` / `theme delete`. Readable lightness gaps always hold. Originally: a Randomize button that makes a new theme, not fully random: keep the logic that makes a theme work (contrast between token pairs, a coherent hue relationship such as analogous or complementary, sane lightness for light and dark), randomize within it
- [ ] Chromatics in WebOS (owner, 2026-10-15; decided 2026-10-25, [brainstorm](brainstorm/2026-10-25_chromatics.md)). `@lilbunnyrabbit/chromatics` is on npm and approved per app (ADR-045). WebOS uses only the package's maths, never copies. Done: Color Games split into four apps (ADR-071); Color Tools (ADR-072); Portfolio: the package has its own featured card beside the studio's (npm, source, "Play it in WebOS" opens Colour Atlas); Colour Atlas (ADR-073). Order: split Color Games (ADR-071), Color Tools (ADR-072), games swap culori, kit colour picker (root dep, own grill), theme audit and desktop CVD (own grill), Mix section. Was:  Bring the whole Chromatics API (OKLCH engine, colour DSL, ~100 colour models, WCAG/APCA analysis, schemes, mixer, export) into WebOS, likely as an app plus a core colour layer. Open questions: depend on the `chromatics` package (not published yet: a new dependency) or vendor its source; what lives in core (theme maths, `derive_theme` today) and what stays in an app; shell commands (`color` values, convert, contrast); how it sits next to Culori (style default)
- [ ] Build WebOS themes with Chromatics (waits on the owner's Chromatics DSL package, 2026-10-25): write a theme in the Chromatics DSL or studio, preview it live on the desktop, check contrast of every token pair, save it as a WebOS theme (feeds export/import and sharing above, and may replace `derive_theme`)
- [ ] Sound effects (window open/close, notifications) — low priority

---

## P3 — Apps

### Port from React (`v0-react` branch)
- **ADR:** [ADR-009](adrs/009-app-ecosystem.md)
- [x] Media Preview app (image, video, audio; PDF lives in PDF Viewer)
- [x] Tic-Tac-Toe game (+ AI, stats, undo)
- [x] Profiler → Activity Monitor system app (per-window DOM activity, FPS, long frames, network, storage, workers; only while open) — [brainstorm](brainstorm/2026-10-11_app-ports.md)

### App catalogue
- **Brainstorm:** [2026-10-12 App candidates](brainstorm/2026-10-12_app-candidates.md): every candidate rated build now / after a gate / skip, and the rules for building apps in parallel
- [x] Categories + launcher sections + ranked search (ADR-001 revision, 2026-10-12)
- [x] Batch 1 (2026-10-12): Calculator, Minesweeper, 2048, Snake, Maze, RNG Tools, Dev Tools, Unit Converter, Speed Reader, Music Visualizer, Paint. Built in parallel worktrees; never run by hand yet
- **Triage:** [2026-10-14 App triage](brainstorm/2026-10-14_app-triage.md): yes / maybe / no for every remaining app, and the core work each yes app waits on
- Remove the `example` app: left for now (owner, 2026-10-14); `ui`, `session` and `router` browser tests launch it
- [-] Wave 2 follow-ups ([triage log](brainstorm/2026-10-14_app-triage.md#wave-2-results)). Done 2026-10-15: shell commands for every new app, File Explorer Compress / Extract here, shared CodeMirror module (now `$kit/components/code`, ADR-048), core `write_image`, shared `Ticker` (one wall-clock-aligned clock per interval), widget resizing (`widget_size`), App Library, PWA install, word + typo app search, keyword pass. Left: kit additions (colour swatch picker, stat tile, tree list, `Segmented` disabled / icon-only / controlled, `format_date` without year, `NotificationType.SUCCESS`), `print_html` waiting for fonts
- [ ] Wave 3 follow-ups (agents' reports, 2026-10-15):
  - [ ] Kit: colour swatch picker (Soundboard, Nonogram), stat tile (Game Hub), tree list (Archive), pointer reorder for lists and grids (Kanban, PDF Tools, Soundboard), `Segmented` disabled / icon-only / controlled, `format_date` without the year, `NotificationType.SUCCESS`, `EmptyState` actions wrapping; Style Guide demo for `SideNav` counts
  - [-] Core: `live_file` in the app context and shared day/time parsers in `$lib/core/utils/date` done; the progress-toast job helper is replaced by Tasks (Archive and PDF Tools run on it). Left: a public `FilesService.ensure_directory(path)`
  - [x] Core → user-app import: zip moved into core (`$lib/core/utils/zip`); File Explorer and Archive both use it
  - [ ] Value types with secondary actions (Diff's "Compare with…" on files had nowhere to go)
  - [ ] `print_html` waits for `document.fonts.ready`
  - [x] Terminal: wide tables clip on phones (`since`, `alarm ls`, `rec list`): first column pinned, edge fade while columns are hidden (owner, 2026-10-20)
  - [x] Pinning a widget twice quickly from the shell makes a duplicate (`since pin`, `quno pin`): the desktop list hasn't caught up (`write_widget` lists the entry at once; `quno pin` / `quno t pin` check first)
  - [ ] Widgets: resize from any corner; a Resize item in the widget menu
  - [ ] Activity Monitor: highlight a widget on the desktop; counts of shared clocks and app-data cells
  - [x] Media Preview: no length for MediaRecorder WebM recordings (no duration header): seek past the end once, then back
  - [ ] Diff: "Paste text" only reveals the editors; editors rebuild (and lose scroll) on outside changes
  - [-] PDF Tools: Organize overwrites without a disk-change check, errors from commands show as a terminal line plus the task's failed toast with Retry, by design (owner, 2026-10-17). Split's default range follows the PDF's page count (done 2026-10-16); JPEGs follow their EXIF orientation (done 2026-10-17)
  - [ ] Recorder: test a real microphone (agents' sandbox blocked audio)
  - [x] Pomodoro / Clock / Calendar alerts need a window or widget alive; see Background scheduler (all done 2026-10-21)
- [-] Batch 1 follow-ups: in-app commands go through ShortcutsService (ADR-030, 2026-10-13); done 2026-10-12: kit Textarea, CopyButton, Slider, pressed buttons, Segmented `sm`, BoardOverlay, "Game app" pattern; close guard + `set_title` (Paint). `write_image(path)` done (2026-10-15, now `$kit/utils/image`). Left: colour well, anchored popover, `Input` invalid state, `Select` groups, regex tester in a worker

### New System Apps
- [x] Markdown preview: Edit / Split / Preview in Text Editor, `marked` in a sandboxed frame (2026-10-13, ADR-030)
- [x] CSV Viewer (`.csv`/`.tsv` as a table)
- [x] HTML Preview (sandboxed iframe, `srcdoc`, no `allow-same-origin`)
- [x] Calculator (2026-10-12)
- [x] Text Editor: Text Viewer renamed and rebuilt on CodeMirror 6, save / save as / new, close guard, disk-change reload and banner (2026-10-13, ADR-030)
- [x] Open from device: every Open… gets a secondary device action, read in memory with no OPFS copy (2026-10-13, ADR-031)
- [x] Paste to open (2026-10-26, [ADR-076](adrs/076-paste-to-open.md), [brainstorm](brainstorm/2026-10-26_paste.md)): Paste… in every Open… and Ctrl+V while the picker is up; a clipboard view of the system item and the files copied in WebOS; copying in Explorer writes the paths as text; `clip ls`; the kit's `paste_files` replaces the per-app paste handlers and works right after a window opens and in a popped-out window; paste added to PDF Tools, Video Tools, Birdseye, Music Visualizer, Soundboard, Font Viewer, Metadata, Hex Viewer, Media Preview, PDF Viewer, Nonogram from an image and the Settings wallpaper. Next: Paint and Hopsprite (open or insert)
- [x] Style Guide (component showcase)
- [x] Docs (2026-10-26, [ADR-075](adrs/075-docs-app.md), [brainstorm](brainstorm/2026-10-26_docs-app.md)): the repo's `docs/` (system, ADRs, design, apps, roadmap) as a system app, read in place with a sidebar, search over titles and headings and a table of contents; generated visuals from the docs' own tables and live registries: the service graph and each service's neighbourhood from the running kernel, the ADR timeline with revision counts, the app atlas, the persistence map and roadmap progress; `docs [topic]`; Kernel's Open docs. Next: the owner picks home A (overview) or B (map), full-text search

### Games
- **ADR:** [ADR-009](adrs/009-app-ecosystem.md)
- [x] Game Hub: library with play time, Today tab with daily puzzles and streak, stats, widget (2026-10-14)
- [x] Nonogram: black and white (2026-10-13); colour mode, editor with uniqueness check, `.nonogram` files (2026-10-14). Hand-made colour pack not done
- [x] Solitaire (Klondike) (2026-10-14)
- [x] Daily puzzles: `daily` prop in 8 games, Game Hub Today tab (2026-10-14)
- [x] Games on the kit: Stopwatch pauses when unseen, play time, Sudoku timer fix (2026-10-14)
- Later: Chess
- [x] Letterer, Wordle and variants (owner, 2026-10-14; built 2026-10-17, [brainstorm](brainstorm/2026-10-17_app-wave-4.md)): classic at 5/6/7 letters, 2/4/8 boards, Dodge (Absurdle), Math (Nerdle), hard mode, Survival, daily. English lists from ENABLE, filtered by frequency; renamed from Wordle (trademark)
- [x] Sokoban (2026-10-17): generated levels, solvable by construction, solver-checked minimum pushes, daily. Left: Hint (the solver can power it), tap-to-walk
- [x] Blocks (2026-10-17): falling blocks, Marathon and Sprint 40; the daily is a 40-line sprint because Game Hub's daily record keeps the lowest time. Recording a score instead changes `plays.json` (owner's call)
- [x] Four Walls (idea from LaxDOTexe, 2026-10-28, [ADR-084](adrs/084-four-walls.md), [page](apps/four-walls.md)): falling blocks on a square where every wall is a floor; four triangular zones, zone lines clear and collapse toward their wall; the game picks each piece's wall (Cycle, Random), a seeded daily ranked by score, `four-walls daily [day]`; pieces, kicks and the 7-bag moved to `$kit/games/tetromino`. Later: a mode where the player picks the direction
- [x] Tight Spot (2026-10-28, [ADR-086](adrs/086-tight-spot.md), [page](apps/tight-spot.md)): top-down parking with a kinematic Ackermann car (rear-axle pivot, 5.3 m turning radius, rate-limited wheel, P/R/N/D, creep), hand-written SAT collision, a seeded chunk grid; fourteen kinds of spot, a seeded daily, 42 levels and a 3 × 3 open lot; keyboard, and a steering wheel with pedals on touch; parking sensors; a planner test finds a path into every spot it samples (all kinds with each of their vehicles at three difficulties over 8 seeds, every level, two open lots). Vehicles (2026-10-28): a van, a pickup, a city bus and the hatchback with a box trailer (one-trailer kinematics, jackknife past 70°), each spot picking its vehicle; five more spots (end bay, bus stop, depot, driveway, slipway, which made the 42 levels), the camera zoomed by vehicle length, and a planner test that reverses every trailer spot from the round's own start into the bay. Precision and vehicle choice (2026-10-28): a 0–100% precision score from centring and straightness with a Perfect badge and achievement, a vehicle picker in Spots and the open lot (hatchback, van, pickup or trailer there), bests per kind and vehicle. Later: tilted 3D view, infinite streamed world, slip and drift physics, weather, AI cars, trailer types
- [x] Drive Hub (2026-10-28, [ADR-087](adrs/087-driving-hub.md), [page](apps/tight-spot.md)): Tight Spot split into a driving core and a parking game, then renamed Drive Hub: a yard you drive around with a building per game (Tight Spot's car park, a shut one for the next), a garage pad to try every vehicle, cones and bays, contact as a bump; roof signs and lit doorways, the whole yard on landing; a Games switcher in every toolbar marking the last game; a `game` prop for links
  - [x] Warehouse forklift game (2026-10-29, [ADR-087](adrs/087-driving-hub.md), [page](apps/tight-spot.md), [how to add a game](apps/drive-hub-games.md)): rear steer in the core model (`drive`), a forklift with forks, beacon and reverse beeper in the garage; seeded warehouses with racks, aisles, pillars and a dock; jobs of one to four pallets, lift with the forks fully in and square, lower inside the target and straight; stars for the job, moves and a planner-made par time, precision per drop; random jobs, 16 levels and a daily; every level proven from the start; one Game Hub daily row per game (Parking, Forklift). Next: the next games in parallel
  - [x] Forklift rack tiers (2026-10-29, idea from LaxDOTexe, [brainstorm](brainstorm/2026-10-29_forklift-rack-tiers.md), [page](apps/tight-spot.md#upper-tiers-and-the-side-view)): rack bays with two or three tiers (floor, 1.5 m, 3 m), the job picking and putting away on upper tiers more often with difficulty, a tier pill and stacked stock from above; at an upper tier the forklift stops at the rack face and a side view opens (mast, forks, rack, height readout, the pocket window): raise and lower at a fixed rate, drive in and back out, ±4 cm clean, up to 10 cm a scrape that costs precision, past that a hit; par adds 10 s per upper lift or put-down; a Top shelf achievement; levels re-proven (aisles 4.4 m at their tightest)
  - [x] Hot Lap race track game (2026-10-29, [ADR-087](adrs/087-driving-hub.md) revision, [brainstorm](brainstorm/2026-10-29_drive-hub-wave-3.md), [page](apps/tight-spot.md#hot-lap-f1)): the F1 car on three hand-laid circuits (Meadow, Harbour, Ridge) with kerbs, grass that slows it and walls that void the lap; speed-limited steering (curvature at most a_lat / v², in core `step()` for specs that set `a_lat`) until the slip model; three-lap sessions with sectors, lap and best times; a ghost of the best lap per track saved in the app's data folder; par from a minimum-curvature racing line and speed profile, stars within 20 % and 8 % of it; a camera that looks ahead and pulls back with speed; the track of the day ranked by time in Game Hub. Later: slip physics, seeded tracks

  - [x] Ferry Loader (2026-10-29, [brainstorm](brainstorm/2026-10-29_drive-hub-wave-3.md), [page](apps/tight-spot.md#ferry-loader-ferry)): a drive-through ferry deck; a queue of 3–6 garage vehicles built from a balanced solution packing, each driven up the stern ramp and stowed in any lane 0.3–1 m behind the one ahead; undo the last vehicle; a port/starboard balance gauge worth a star, all aboard and a planner par time for the others; 12 levels, random sailings and a daily in Game Hub; contact ends the sailing

  - [x] Mow Day (2026-10-29, [brainstorm](brainstorm/2026-10-29_drive-hub-wave-3.md), [page](apps/tight-spot.md#mow-day-mower)): the zero-turn mower on seeded gardens (hedges, a patio and shed start, flower beds, trees, a pond); a game-owned cutting deck, a 15 cm coverage grid with stripes by pass direction drawn from a cached layer, overlap, flowers that cost lawn; the coverable lawn flooded from the planner's lattice in a worker; stars for 90 %, overlap and a par from up-and-down passes; 12 levels, random lawns and a daily in Game Hub; saved in the app data folder. Later: tractor and trailed mower, snowplough
- [x] Drive Hub vehicles, wave 1 (2026-10-29, [ADR-088](adrs/088-vehicle-models.md) revision, [brainstorm](brainstorm/2026-10-28_drive-hub-vehicles.md), [page](apps/tight-spot.md)): 17 more vehicles in the garage, in shelves: city car, SUV, stretch limousine, camper van, garbage truck, fire engine, coach (tag axle), double-decker, articulated bus (the one-trailer model), the taxi, police car and ambulance as looks with animated emergency lights, and towing rigs with a caravan, a boat, a horse box, a tractor and farm trailer and a quad and trailer; each spot lists the ones the planner proves (proven in two new test files beside the sweeps), levels keep their vehicles; a camping pitch spot between caravans and hedges for the caravan, closing each lap (45 levels); the articulated bus parks at the bus stop (its own lane) and a drive-through depot. Next: W2, the drive union and hitch chains
- [x] Drive Hub fun vehicles, wave 4 (2026-10-29, [ADR-088](adrs/088-vehicle-models.md) revision, [page](apps/tight-spot.md)): a Fun shelf in the garage with a tuk-tuk, a golf cart, an ice resurfacer, a shopping trolley and an F1 car, front-steer specs with their own drawings; the tuk-tuk and the golf cart in every car spot and the open lot, the F1 car in the open lot (planner-proven); lot layouts never smaller than the hatchback's; the camera zooms in on small vehicles
- [x] Drive Hub trucks and hitch chains, wave 2 (2026-10-29, [ADR-088](adrs/088-vehicle-models.md) revision, [brainstorm](brainstorm/2026-10-28_drive-hub-vehicles.md#wave-2-decided-2026-10-29), [page](apps/tight-spot.md)): the single trailer became a hitch chain (one-trailer rigs unchanged bit for bit), a jackknife limit per hinge and the card naming it; a Trucks shelf with a box truck, a cab-over semi-trailer truck, a truck and drawbar trailer and a road train, a baggage train and a tractor with two trailers; a loading dock spot where the semi reverses to a door from a set-up start and the long rigs drive down dock lanes, closing each lap (48 levels); the box truck at the bus stop and the depot. Next: W3, skid, frame, all-wheel and crab steer
- [x] Drive Hub Airport (2026-10-29, [brainstorm](brainstorm/2026-10-29_drive-hub-wave-3.md), [ADR-087](adrs/087-driving-hub.md) revisions, [page](apps/tight-spot.md#airport)): built as Pushback, renamed Airport with four jobs: a baggage run (the baggage train from a baggage hall to an aircraft's aft hold door between parked aircraft and ground kit, forward only, guaranteed by a generator that drives the route before placing kit), a tow to the gate (an aircraft towed nose first from a remote stand, proven by a towing driver), a turnaround (bags, then a vehicle swap to the pushback tug and the push; the daily) and the pushback: the tug pushes an A320-sized airliner (a hitch link hanging ahead, the nose gear's lock as its limit) off a seeded stand between parked aircraft and jet bridges onto the taxiway, nose gear on the stop mark, facing the way ATC says (shown and read aloud); two heights: tugs and baggage carts pass under wings and tailplanes, an aircraft's wings meet only other wings, tails and tall things, its fuselage both heights; stars for done, no change of direction and a par from a pushback driver; random rounds and levels per job, one daily in Game Hub; proven for a few seeds per job. Later: a widebody, a push round a corner
- [x] Drive Hub GT car (2026-10-29, [page](apps/tight-spot.md#vehicles)): a quick coupé in the garage that parks in every Tight Spot car kind and the open lot; the GT, the garage F1 and Hot Lap's race car turn less sharply at speed (`VehicleSpec.a_lat`, [ADR-089](adrs/089-driving-test.md) revisions), every other vehicle keeps full lock at any speed

- [x] Drive Hub Valet Rush (2026-10-29, [brainstorm](brainstorm/2026-10-29_drive-hub-wave-3.md), [ADR-087](adrs/087-driving-hub.md) revision, [page](apps/tight-spot.md#valet-rush-valet)): cars pull up at a stand on a seeded schedule that speeds up; take each to any free bay of the open lot, walk back (the clock jumps by the distance), fetch it when its owner returns; tips for a quick return and a precise park; a touch is a dent that costs the car's tip and the shift goes on; four waiting ends the shift; the bus now and then, into a coach bay; queue strip and return timers; a daily ranked by score; a par valet holds the stand for five minutes on a few seeds; arrivals wait off the street until their place and the lane behind it are clear of the valet's car, and a fetched car can be left in any bay to switch cars
- [x] Drive Hub open lot: kerb bays and garages (2026-10-29, [brainstorm](brainstorm/2026-10-29_drive-hub-wave-3.md), [page](apps/tight-spot.md#world-chunks-and-plans)): parallel bays let into the kerb along the east–west roads (a kerbside chunk) and an underground garage lot (dim floor, walls, a pillar on every bay line, a ramp with P −1 painted at the top), in Tight Spot's open lot and Valet Rush; proven on two seeds, every free bay for the cars and a sample for the trailer; an Underground spot in Spots, Any and the daily (not in the levels): down the ramp and in between two pillars, neighbours parked
- [x] Drive Hub multi-floor garages (2026-10-29, [ADR-090](adrs/090-drive-hub-portals.md), [page](apps/tight-spot.md#multi-storey-garage)): core portals (a mouth and a rigid transform; the rig carried after `step()` with speed, gear and steer kept; the planner crosses them, carrying its goal), floors side by side labelled −1, −2, −3 with the camera cutting through each ramp behind a fade; a Multi-storey spot (Spots, Any, the daily) one to three floors down a walled straight ramp and a spiral helix round a stair core, cars and SUVs only under a height bar, proven for each; the open lot's garage gains a floor below in Tight Spot and Valet Rush (the walk back follows the ramps, the bus stays out); the Underground spot tightened with a walled ramp
- [x] Drive Hub parking difficulty pass (2026-10-29, [brainstorm](brainstorm/2026-10-29_drive-hub-wave-3.md), [page](apps/tight-spot.md#levels-and-spots)): every Tight Spot kind's tightest end set to the tightest the planner still solves (bays down to 2.1 m, aisles, lanes, kerb gaps, doors and ramps narrower, the camper van out of the garage door); a hardest lap of 18 levels after the 48 (every kind at its tightest, the two garages last); Spots and the daily up to the tightest
- [x] Drive Hub Hot Lap turned view and Valet overview (2026-10-29, [brainstorm](brainstorm/2026-10-29_extreme-parking.md), [page](apps/tight-spot.md#hot-lap-f1)): a Turn view with car setting in Hot Lap, off by default, that turns the board so the car points up, eased; Valet Rush's between-cars view fits the street and leans toward garage floors holding cars only as far as the street stays whole, so a phone keeps the cars readable
- [x] Drive Hub Show hitboxes (2026-11-04, [page](apps/tight-spot.md#drawing)): a setting, off by default, that outlines the exact collision shapes of the player's vehicle (trailers, forks, a carried pallet, a towed aircraft's parts) and of every parked vehicle, in the yard and every game
- [x] Drive Hub level track and town progress (2026-11-07, [ADR-087](adrs/087-driving-hub.md) revision, [brainstorm](brainstorm/2026-11-07_drive-hub-progression.md), [page](apps/tight-spot.md#the-yard)): one shared level track in the core (stars per level, the next opening when the one before is done, bests, a level picker with stars, the "every level" achievement feed) under Tight Spot, the Warehouse, Ferry Loader, Mow Day and Airport; each doorway's lit sign shows its game's stars, and a licence card in the yard's toolbar lists every game's stars and achievements; Airport's Ramp lead counts all 36 levels. Next: ladders for Rodeo, Hot Lap, the Driving Test and Valet Rush, levels that introduce things in Ferry, Mow Day and Airport, Yard Shunter
- [x] Drive Hub Yard Shunter (2026-11-07, [ADR-087](adrs/087-driving-hub.md) and [ADR-088](adrs/088-vehicle-models.md) revisions, [brainstorm](brainstorm/2026-11-07_drive-hub-progression.md), [page](apps/tight-spot.md#yard-shunter-shunter)): hitch chains couple and drop in the core (a standing chain latches within 8 cm and 10°), a yard shunter on the Trucks shelf; a new game: seeded freight yards with dock doors, trailer bays and staging lanes, back under each trailer's kingpin, tow it and drop it square inside its target, a bump costs 5 s; 12 levels bringing tighter rows, a converter dolly and doubles, random jobs of 1–4 drops and a daily; stars for the job, the moves and a planner par time; eight achievements; a dock building in the Industrial district; every level proven by the planner
- [x] Drive Hub Rodeo and Hot Lap ladders (2026-11-07, [ADR-087](adrs/087-driving-hub.md) revision, [brainstorm](brainstorm/2026-11-07_drive-hub-progression.md), [page](apps/tight-spot.md#levels)): Rodeo gets 12 levels in set vehicles (tighter gates, longer and denser slaloms, a fenced bay for a three-point turn, a van, a bus, a trailer), each planner-proven, stars for done, no cone down and a planner par; Courses keeps the free play and the daily. Hot Lap gets stars per track and nine seeded circuits after the three hand-laid ones, tougher as they go, each opening at two stars on the one before, plus a random circuit; par from the racing line, ghosts per track; both on the shared track with door stars and an every-level achievement
- [x] Drive Hub Driving Test ladder (2026-11-07, [ADR-089](adrs/089-driving-test.md) revision, [page](apps/tight-spot.md#generated-routes-levels-and-the-daily)): stars by minors, 12 levels opening in order (the three hand-made routes, then nine seeded routes over the town's road graph, 5 to 9 junctions, built round the stop line, the roundabout, the lights and the one-way street), random routes and a Game Hub daily ranked by fewest faults, then time; every generated level driven clean by the proof driver
- [x] Drive Hub Valet Rush shift levels (2026-11-08, [ADR-087](adrs/087-driving-hub.md) revision, [page](apps/tight-spot.md#shift-levels)): 12 levels, each a set number of cars and its own arrival rules, bringing in the bus, the garage floors and a rush hour; stars for the target score, a higher one and no dents; the next opens after a star; the endless shift and its daily stay; the par valet holds every level
- [x] Drive Hub levels that introduce things (2026-11-07, [ADR-087](adrs/087-driving-hub.md) revision, [brainstorm](brainstorm/2026-11-07_drive-hub-progression.md)): levels appended to Ferry Loader, Mow Day and Airport, each new thing on a level of its own, then mixed
  - [x] Ferry Loader (2026-11-07, [page](apps/tight-spot.md#levels-that-bring-something-in)): nine levels (13–21) bringing in trucks with semi-trailers, caravans, a tide that sets the linkspan at an angle, and an upper car deck up an internal ramp through portals with a height bar for anything taller than a van; every level proven by the planner
  - [x] Mow Day (2026-11-08, [page](apps/tight-spot.md#mow-day-mower)): nine levels (13–21) bringing in stripes in a set direction and a checkerboard as the second star, steep banks mown only along the fall line, and big fields cut with a tractor and a trailed gang mower; every level at least 85 % coverable by the flood (a towed lattice for the tractor)
  - [x] Airport (2026-11-07, [page](apps/tight-spot.md#airport)): six pushback levels (13–18) and three tow levels (9–11) bringing in an A350-class widebody with its own shape and heights and a heavy tug, and a push round a bend in the taxiway; Ramp lead counts all 45; every level proven by the pushback and tow drivers
- [x] Harbour (2026-11-06, [ADR-096](adrs/096-harbour.md), [brainstorm](brainstorm/2026-11-06_harbour.md), [page](apps/harbour.md)): a top-down boat docking sim, its own app, on a play2d kit split out of Drive Hub (geometry, SAT collision with the minimum translation vector, camera, loop, seeds, palette, HUD pieces). A 3-DOF hull with feel-based specs and solved coefficients: a RIB with a vectored outboard and a 10 m yacht with prop wash on the rudder and prop walk; soft fender contacts graded kiss, bump, hard; docked when square and stopped in the berth for a second, then the crew put the lines on; stars for docked, gentle and on time, Perfect at 95 %; 8 levels (alongside and box berths), random and a Game Hub daily, every one proven by a planner and an autopilot that sets par; a harbour you sail around with gates and a boat shed; lever with detents or hold to thrust, a wheel that stays, knots.
  - [x] Realistic handling and the coaster (2026-11-07, [ADR-096](adrs/096-harbour.md) revision, [page](apps/harbour.md)): turning retuned to real circles (full lock about a boat length, a tenth of the wheel a gentle curve) with a progressive wheel, a keel that grips harder at the leading end so the turn builds and carries on, slower rudders, a bow wave and heel; a third boat, a 45 m cargo coaster with bow and stern thrusters (Q E, Z X, a touch pad); the harbour and the levels sized from each boat's turning circle, and an autopilot that crabs the coaster in on its thrusters. Next (P2): wind and gusts, current, the twin cruiser, stern-to and buoy spots
- [x] Airfield (2026-11-07, [ADR-098](adrs/098-airfield.md), [brainstorm](brainstorm/2026-11-07_plane-sim.md)): a side-view takeoff and landing sim in Harbour's style; a real longitudinal flight model with stalls, flaps and ground effect; a trainer taildragger, a bush STOL, an airliner and a glider; wind, gusts, windshear, thermals and sink; touchdown graded by sink rate; five levels per plane proven by an autopilot; a side-view home airfield hub with a hangar picker. Built in three waves, feel first
  - [x] Wave 1 (2026-11-07, [page](apps/airfield.md)): the longitudinal flight model and the trainer taildragger solved from feel specs, the home airfield with a hangar picker, free flight round the wrapping world (the scripted air turn dropped the same day), graded touchdowns and crashes, desktop and touch controls; experimental and local, not in the changelog until wave 3
  - [x] Waves 2 and 3 (2026-11-07, [page](apps/airfield.md)): a bush plane, a 70 t airliner (nose wheel, jet spool, spoilers, reverse, autobrake) and a glider (airbrakes, winch launch, ground crew) solved from feel specs; wind, gusts, windshear, thermals and ridge lift with windsock, cloud and cumulus cues; 20 levels (five per plane) on courses with hills, strips at height, water and solid obstacles, every one proven by an autopilot that sets par; gates on the apron, random landings and a Game Hub daily; stars, progress and achievements. Released as experimental in 4.8.0
  - [x] On-screen controls on desktop (2026-11-08, [page](apps/airfield.md#controls)): Settings › On-screen controls, Auto (touch screens), Always (mouse too) or Never, shared with Lunar Lander
- [x] Lunar Lander rework (2026-11-07, [ADR-099](adrs/099-lunar-lander-rework.md), [brainstorm](brainstorm/2026-11-07_lunar-lander-rework.md), [page](apps/lunar-lander.md)): the arcade game rebuilt in the Harbour and Airfield pattern on a play2d rounds kit shared with both (round refs and charts, the chart worker, bests, the sound base); a real-scale 3-DOF lander model with feel specs solved into thrust, RCS or split thrust and legs; the lander, twin pods and shuttle on the Moon, Mars and Earth; a throttle lever with a Hover detent; a base you fly around with mission pads and a hangar picker; 15 missions (pads in craters and on ridges, canyons, caves, cargo and crew), each proven by an autopilot that sets par; a random mission and a Game Hub daily ranked by time. Experimental until tuned by feel
  - [x] On-screen controls on desktop (2026-11-08, [page](apps/lunar-lander.md#controls)): Settings › On-screen controls, Auto (touch screens), Always (mouse too) or Never, shared with Airfield
- [x] Drive Hub tyre support and Tight Spot Extreme (2026-10-29, [ADR-091](adrs/091-drive-hub-tyre-support.md), [brainstorm](brainstorm/2026-10-29_extreme-parking.md), [page](apps/tight-spot.md#extreme)): core `support()` (a contact point per tyre, trailers' too, checked against a scene's optional ground; the planner keeps every tyre 5 cm inside it), and a fourth Tight Spot mode, Extreme: nine hand-made courses, each with its own vehicle (planks over a pit, a narrow bridge, long planks, a car transporter's ramps and deck, a dogleg, a quay edge in the van, switchbacks, offset planks, hairpins in the pickup); a wheel over the edge ends the round with the car tipping over and the edge named; stars from moves, next course unlocks, saved in `parking.json`; every course proven by the planner with its tyres on the ground
- [x] Drive Hub town car park (2026-10-29, [ADR-090](adrs/090-drive-hub-portals.md) revision, [page](apps/tight-spot.md#the-yard)): Tight Spot's building in the town is a real multi-storey: a ramp through the back of its doorway leads through portals to three tight floors east of the town (the Multi-storey garage, free roam, nothing scored), the camera cutting and closing in below; a lit doorway at the end of −1's aisle opens Tight Spot on its Multi-storey spot and brings you back there; cars and vans only, anything else stops at the height bar

- [x] Drive Hub Rodeo (2026-10-29, [brainstorm](brainstorm/2026-10-29_drive-hub-wave-3.md), [page](apps/tight-spot.md#rodeo)): any garage vehicle on a seeded course scaled to its size and turning circle, gates in order, a cone slalom, a stop box and a reverse gate, timed; a knocked cone adds 5 s, the fence ends the run; bests per vehicle and course in the app's data folder; a daily with a fixed course and vehicle, ranked by time; planner-proven for a few vehicle and course pairs
- [x] Drive Hub machines, wave 3 (2026-10-29, [ADR-088](adrs/088-vehicle-models.md) revision, [brainstorm](brainstorm/2026-10-28_drive-hub-vehicles.md), [page](apps/tight-spot.md), [game authors](apps/drive-hub-games.md#drive-kinds)): the drive union is complete: all-wheel and crab steer (a crab mode on X and a Crab chip), skid steer that pivots on the spot with tracks that scroll per side, frame steer that bends in the middle; every existing vehicle unchanged bit for bit; planner moves per drive (pivots, crab moves, a bend that ramps as it rolls); a Machines shelf with a skid-steer loader, a zero-turn mower, a tank, a wheel loader, an articulated dump truck and a telehandler, the forklift moved there, and a ladder truck in Service; the skid steers in every car spot, the tank and the telehandler in most, the loader at the bus stop, depot and loading dock, the dump truck and the ladder truck at the depot and the loading dock (planner-proven); keyboard hints and a how-it-drives line per drive on the start and garage cards
- [x] Drive Hub Driving Test (2026-10-29, [ADR-089](adrs/089-driving-test.md), [brainstorm](brainstorm/2026-10-29_driving-test.md), [page](apps/tight-spot.md#driving-test-test)): a hand-made town driven on the right (a lane graph of six junctions, a roundabout, lights, generic EU signs, stop and give-way lines, zebras, a one-way street with lane arrows, lay-bys with parked cars, the test centre's car park); three routes with an examiner who speaks each direction a few seconds before the junction; about ten pure fault checks into minor, serious and dangerous faults, a pass with up to 15 minors, a fault sheet that explains each one; a bay park mid-route judged like Tight Spot and a pull-up at the end; best result per route in the app data folder; turn signals in the driving core (Z and X, the D-pad, touch buttons, self-cancelling, blinkers on every vehicle; crab moved to V) and the grip cap moved to the core; a proof driver drives every route with no faults. Later: AI traffic, pedestrians, a daily, more towns, licence categories
- [x] Drive Hub street (2026-10-29, [ADR-087](adrs/087-driving-hub.md) revision, [brainstorm](brainstorm/2026-10-29_drive-hub-wave-3.md), [page](apps/tight-spot.md#the-yard)): the yard became a street from a gate in the west wall, a building per registered game in pairs either side of the road, growing east with every new game; the landing frames the gate and the first pair; a roof look for each of the six coming games; the open lot moved to the driving core for the next game to share
- [x] Drive Hub town (2026-10-29, [ADR-087](adrs/087-driving-hub.md) revision, [brainstorm](brainstorm/2026-10-29_drive-hub-wave-3.md), [page](apps/tight-spot.md#the-yard)): the street became a small town, four districts (Town, Sport, Waterfront, Industrial) facing a ring road round a plaza with the garage, each growing along its row; every building shaped like its game, a third smaller, named on its roof far out and by a lit doorway sign close in; a practice lot on the quay; the static town cached; a shelf and vehicle picker in the yard's toolbar swaps the vehicle in place (to the nearest clear spot when it doesn't fit)

- [x] Drive Hub controller support (2026-10-29, [brainstorm](brainstorm/2026-10-29_drive-hub-controller.md), [page](apps/tight-spot.md#controls)): every Drive Hub game plays with a standard game controller: the left stick sets the wheel, the triggers are analog gas and brake by direction, A/B/Y gears, X crab, Menu the primary key, View try again; rumble on a bump and close to things (a Rumble setting next to Sound); a "Controller connected" hint
- [x] Color Games (2026-10-18, [brainstorm](brainstorm/2026-10-18_color-games.md), [ADR-050](adrs/050-per-mode-dailies.md)): Recall (Dialed), Odd one out, Gradient sort, Hex guess; a daily per mode with its own Game Hub row, practice, share line with a solo challenge link; culori as the app's own dependency
  - [x] Split into four apps: Color Recall, Odd One Out, Gradient Sort, Hex Guess, with `replaces` for the old id ([ADR-071](adrs/071-split-color-games.md), 2026-10-25): same daily seeds, old links, installed and offline entries, saved windows, taskbar pins, file defaults, recents and desktop or home shortcuts map to the new apps; shared code in `color-recall/`, still on culori
  - [ ] Swap culori for `color-tools/color.ts` (chromatics) after Color Tools. Colour shell commands: nothing for now (2026-10-25)
- [x] Brackets (2026-10-17, owner's ideas notes): knockout, double elimination, round robin, race-points cup, `.bracket` files
- [x] Maze (generate, solve, play; 2026-10-12)
- [x] Minesweeper, 2048, Snake (2026-10-12)
- [x] Lunar Lander: three ships with per-thruster physics, gravity presets, air, wind, infinite fuel (2026-10-16)
- [x] Checkout Challenge (idea from LaxDOTexe) (2026-10-25, [brainstorm](brainstorm/2026-10-25_checkout-challenge.md), [page](apps/checkout-challenge.md)): number typing practice as a shop; scan items, type the total exactly on any digit keys or the register keypad, ✓/✗ lamps and customer faces, health bar, Sorry tokens from streaks for a half-damage retype, one-minute days with stars, customer rate and spend follow health, three closures lose the shop, best run. Seeded daily and numpad-only mode later
  - [x] Career mode (idea from LaxDOTexe) (2026-10-28, [brainstorm](brainstorm/2026-10-28_checkout-career.md)): replaces the first rules. A warm-up on the keypad before every shift, typed shopping lists (each price, then the total, right or over/short only at the end), named customers with trust and repeat visits, party orders from trusted regulars, low-trust customers ask for the total twice and call the police, blind mode while watched, jail days close the shop, staff bought with cash type only totals, end-of-day books and restock by product code, days by customer count with no clock, the run saved between days
- [x] Other puzzles, all generated with a proven single answer (2026-10-13): Word Search, Futoshiki, Sudoku, Kakuro, Nurikabe
- [x] Sun & Moon (2026-10-21, [brainstorm](brainstorm/2026-10-21_daily-puzzles.md)): LinkedIn Tango-style suns and moons with `=`/`×` signs, 6×6 and 8×8, daily, hints that name the rule
- [x] Hutches (2026-10-21, [brainstorm](brainstorm/2026-10-21_daily-puzzles.md)): one rabbit per row, column and meadow, none touching (LinkedIn Queens style); generated so the deduction rules alone solve it, hints show the next step, daily at 8×8. Region borders in `$kit/games` (`region_edges`)
- [x] Hop (2026-10-21, [brainstorm](brainstorm/2026-10-21_daily-puzzles.md)): LinkedIn Zip-style path through numbered dots that fills the grid, walls on some puzzles, 6×6 to 8×8, 7×7 daily, hints through forced cells
- [x] Sudoku 6×6 (2026-10-22, [brainstorm](brainstorm/2026-10-21_daily-puzzles.md)): LinkedIn Mini Sudoku-style 6×6 grid with 2×3 boxes beside the classic 9×9, same four difficulties scaled by clue count, hints and notes, its own daily (Game Hub lists Sudoku · 9×9 and Sudoku · 6×6)
- [x] Tunnels (2026-10-21, [brainstorm](brainstorm/2026-10-21_daily-puzzles.md), [page](apps/tunnels.md)): Wend-style word paths, every letter used once, 4×5 / 5×5 / 6×5, uniqueness proven against the full accept list, hints, daily
- [x] Plots (2026-10-22, [brainstorm](brainstorm/2026-10-21_daily-puzzles.md), [page](apps/plots.md)): LinkedIn Patches-style garden plots, split the grid into rectangles with one clue each (size and shape), 6×6 to 9×9, 7×7 daily, generated so the deduction rules alone solve it, hints place the next proven plot. Second user of `region_edges`

### Productivity
- **ADR:** [ADR-009](adrs/009-app-ecosystem.md)
- [x] Quick Notes (ADR-034, [brainstorm](brainstorm/2026-10-14_quick-notes.md)), quno-inspired
  - [x] App commands (`define_app({ shell })`)
  - [x] Core: `/home/Notes`, ids, Todo | Notes | Inbox tabs, `note`/`notes`/`todo` commands and values, capture dialog with context stamp, Alt+Shift+Q
  - [x] Manifest badge (open todos), shown where the icon shows
  - [x] Desktop widgets (`.widget` files, multi-cell), stickies; on the phone home since 2026-10-19 (spans in the flow, resize in edit mode)
  - [x] Widget resizing: corner grip and Shift+arrows, per-app `widget_size` limits (2026-10-15)
  - [x] Widget styles (2026-10-21, [brainstorm](brainstorm/2026-10-21_widget-styles.md), idea from LaxDOTexe): Card, Glass or Clear per widget from its menu, on the desktop and the phone home; stored in the `.widget` file, passed to the app as `WidgetProps.style`; Clock drops its panels and shadows its digits on Clear
  - [x] Wikilinks and backlinks
- [x] Speed Reader — RSVP, adjustable WPM, position per file (2026-10-12). Video export not ported (mediabunny)
- [x] Markdown to PDF: paged preview, templates, TOC, header/footer, export via print (2026-10-14)
- [x] Work Hours: clock in/out, month view, printable time sheet, widget (2026-10-14)
- [x] Pomodoro and Clock, two apps (2026-10-14)
  - [x] Clock All tab and a widget that lists everything running (2026-10-21, [brainstorm](brainstorm/2026-10-21_clock-all-view.md), idea from LaxDOTexe): running timers, the stopwatch, the next alarm and world clocks on one tab, landed on when two or more things run; the stopwatch moved into `clock.json`, shared by every window; widget lines open their tab, "+N more" opens All
  - [x] Clock timer names editable on the card (2026-10-21, idea from LaxDOTexe): the card title is an inline field, placeholder is the duration, saved on change
- [x] Time Since (2026-10-14)
- [x] IOU (2026-12-20, [brainstorm](brainstorm/2026-12-20_throne-log-and-iou.md#iou-iou)): a ledger per person (date, amount, I gave or I got, what for, note) with the running balance on every row; Settle up adds the balancing entry; people sorted into owe you, you owe and square with totals on top; a usual currency plus any other per entry, each currency kept apart and never converted; widget with the totals and the biggest balances. Later: lent things without an amount, linking a repayment to a loan
- [x] IOU let off part of a loan (2026-12-20, [brainstorm](brainstorm/2026-12-20_throne-log-and-iou.md#iou-let-off-part-of-a-loan-decided-after-4210)): a hand button on every gave or got row lets them off part of it (or notes that they let you off), pre-filled with what's still open and capped at the loan; counts toward zero like a repayment; the loan shows how much is let off, let-off rows are muted, the person view adds up what was let off each way per currency; deleting a loan deletes its let-offs after a confirm
- [x] Throne Log (2026-12-20, [brainstorm](brainstorm/2026-12-20_throne-log-and-iou.md)): toilet visits per profile (people or pets, each with a name, emoji and colour); a live timer per profile that survives a reload and shows in every window, or a past visit by hand; optional Bristol type, rating, place and note, filled in after Stop; edit and delete; dashboard with counts for today, week and month, average time, streak, last visit, visits per day, time of day and Bristol types in hand-drawn SVG; All compares the profiles (7-day average per day, time of day, a table); desktop widget with Start/Stop and today's count. Next: export for a doctor, reminders
- [x] Fuel Log (2026-12-21, [brainstorm](brainstorm/2026-12-21_fuel-log.md), [page](apps/fuel-log.md)): fill-ups per car (date, odometer, litres, full tank or partial, price per litre or total, station with suggestions) and litres per 100 km by the full-tank method, partial fills carried to the next full tank; several cars; edit and delete; dashboard with the average, the last three tanks, the last tank, cost per 100 km, distance, fuel and spend, a litres per 100 km line with the average, spend per month and the price per litre in hand-drawn SVG; one currency for the app. Next: CSV export, notes, service reminders, mpg and km/L
- [x] Fuel Log round 2 (2026-12-22, [brainstorm](brainstorm/2026-12-21_fuel-log.md#round-2-2026-12-22-first-fill-per-fill-stats-month-trends)): "tank was full before this fill" with the km since then on a car's earliest fill, stats on each fill row with the difference from the average, litres per 100 km per month, and a month-of-year chart once the log covers more than a year
- [x] Fuel Log round 3 (2026-12-22, [brainstorm](brainstorm/2026-12-21_fuel-log.md#round-3-2026-12-22-missed-fill-ups)): "Missed a fill-up before this" on every fill (the stretch it closes is left out of every average and chart, its km still count, the line breaks there), a "Missed a fill-up?" hint on tanks far below the others, answered with one tap ("Yes, leave it out" or "No, it's right", which keeps it counted and the hint gone); the started-full switch removed
- [x] Frequency (2027-01-01, [ADR-105](adrs/105-frequency-patterns.md), [brainstorm](brainstorm/2027-01-01_frequency.md), [page](apps/frequency.md)): a list of things to count, one tap logs now with undo and an optional note; per thing the history (edit, delete, add past), counts per day, time of day and the average per tracked day; Patterns says in words what goes together on the same day, the day after or within hours, leaving out what could be chance, and compares two things in one chart. Throne Log, Fuel Log and Frequency share `BarChart` and `LineChart` (`$kit/components/chart`). Later: widget, shell commands, reminder, amounts per entry, export
- [x] Easy Recipe Box (idea from Steph) (2026-11-06, [brainstorm](brainstorm/2026-11-06_easy-recipe-box.md), [page](apps/recipe-box.md)): Edit opens a form (title, servings, tags, link, ingredients with amount and unit, plain steps; add, remove, move up and down) that writes Cooklang on save, the first mention of each ingredient in a step becoming its marker and the rest a "You'll need" step; Source stays the raw editor, and a file the form can't keep (sections, notes, comments) says so; New opens an empty form; Paste a recipe splits text copied from a website into title, servings, ingredients and steps for review, no network; tag shelves in the library with Favourites first, a heart that writes `favorite: true`, "From site" for `source:`. Rename and delete from the recipe menu or a card, Cooklang pastes (a chat assistant's answer, fence and all) taken as they are, one grid with Favourites first instead of shelves (2026-11-13). Next: photos, URL import, smarter name matching
- [x] Tea Timer (2026-10-25, [brainstorm](brainstorm/2026-10-25_tea-timer.md), [page](apps/tea-timer.md)): presets for the common teas with temperature, time range, steeps and notes; Light / Medium / Strong across the range, remembered per tea; several cups at once as scheduler jobs; re-steeps with extra time; custom teas, built-ins edited or hidden; °C/°F. Desktop widget later
- [x] Tape Sketch (2026-10-25, [ADR-069](adrs/069-tape-sketch.md), [brainstorm](brainstorm/2026-10-25_tape-sketch.md), [page](apps/tape-sketch.md)): measure-as-you-go sketches, mobile first; tap corners with 45° snap or walk a length and a direction; lengths typed on a big numpad that steps through what is still unmeasured, drawn outside their edge; dimensions, markers, notes, oblique boxes (W × D × H); closure check per closed shape with the implied missing length, area and perimeter, Redraw to scale; units per sketch; `.tapesketch` files, PNG and SVG export. Photo underlay and shell commands later
  - [x] Tape Sketch 3D view (2026-10-25, [ADR-069](adrs/069-tape-sketch.md) revision, [brainstorm](brainstorm/2026-10-25_tape-sketch.md#session-2-3d-view-replaces-the-box-2026-10-25), [page](apps/tape-sketch.md)): a height on any shape, open or closed, measured on the numpad after its edges; a 2D / 3D toggle drawing every shape rebuilt from its lengths and extruded, orbit, pinch, ¾ / Top / Front / Side chips, tap a line to measure it in 3D; hand-written orthographic SVG; format version 2, boxes removed (a version 1 file opens without them); PNG and SVG export the current view. Removed again on 2026-10-27 (next line)
  - [x] Tape Sketch back to 2D (2026-10-27, [ADR-069](adrs/069-tape-sketch.md) revision, [brainstorm](brainstorm/2026-10-27_tape-sketch-2d.md), [page](apps/tape-sketch.md)): 3D view and heights removed (a version 2 file's heights become marker notes on the shape's first corner); a Check lengths switch per shape for hand-drawn 3D boxes; magnet angle set per sketch (45°, Iso, 15°, Custom) with a direction ring in Walk; two-finger rotate with a quarter-turn snap and a compass to turn back, labels upright; numpad keys buzz on touch; format version 3
- [x] Wireframe (2026-11-10, [ADR-102](adrs/102-wireframe.md), [brainstorm](brainstorm/2026-11-09_line-sketch-3d.md), [page](apps/wireframe.md)): furniture, rooms and fences as 3D lines at real lengths, desktop first; every stroke walks from a point along X, Y or Z with a typed length (axis from the drag, the numpad and a direction ring on a phone), slopes between points, floating points by offset, move by an axis offset; box, extrude and copy along an axis × n, merge overlapping points; every length labelled upright; orbit with Cavalier, Isometric, Front, Side and Top; colour per line; `.wire` files, PNG and SVG export, undo. Groups, Inkscape import and perspective later
- [x] Wireframe place, clipboard and faces (2026-11-10, [ADR-102](adrs/102-wireframe.md) revision, [brainstorm](brainstorm/2026-11-10_wireframe-place-and-fill.md), [page](apps/wireframe.md)): Move (G), Duplicate (Mod+D) and Paste (Mod+V) hold a part by one corner and drop it on a point; Copy (Mod+C) puts it on the system clipboard as text, pasted in any Wireframe window; All lengths toggle (Shift+L) remembered in the app's settings file; Fill (F) turns a closed flat loop into an opaque face drawn back to front with the lines, in the view and in exports; `.wire` version 2 adds faces
- [x] Kanban, a personal "life" board (2026-10-14)
- [x] Calendar, with Work Hours days and Kanban due dates (2026-10-14)
- [x] Proposals app (idea from LaxDOTexe) (2026-10-21, [ADR-058](adrs/058-proposals.md), [brainstorm](brainstorm/2026-10-21_proposals.md), [internals](apps/proposals.md)): a notebook of app pitches with the eight guide sections, status chips, a filter and a fill meter; pictures inline or full width inside the text by paste, drop, picker, camera or a sketch pad, downscaled to 1200 px WebP; `.proposals.md` Markdown with data-URL images, hand-edit tolerant; Send the notebook or one proposal through the share sheet, else a download
  - [ ] Kinds (app, feature, bug) with their own sections, status coming back from the owner, a generic notebook: next session topics in the brainstorm
- [x] Warren, a word processor (idea from LaxDOTexe) (2026-10-21, [ADR-059](adrs/059-warren.md), [brainstorm](brainstorm/2026-10-21_warren.md), [internals](apps/warren.md)): Lexical without a framework; headings, bold, italic, sizes, lists, word and character counts; A4, Letter or A5 sheets with user page breaks, or one continuous page; Change everywhere in one undo step, words used most, AI synonyms on desktop; `.warren` files; .docx export and PDF through print; `doc count`, `doc export --docx`
- [x] Warren Lexical Extensions and wave A (idea from LaxDOTexe) (2026-10-21, [ADR-059](adrs/059-warren.md) revisions, [brainstorm](brainstorm/2026-10-21_warren.md#follow-up-2026-10-21-ultra-functional), [internals](apps/warren.md)): editor built from Lexical Extensions; strikethrough, sub/superscript, clear formatting with shortcuts; horizontal lines and check lists (format version 3); outline navigation; reading time, selection counts, a word goal per document; smart quotes, dashes and ellipsis; themed spelling underline
- [x] Warren wave B, the CV wave (idea from LaxDOTexe) (2026-10-22, [ADR-059](adrs/059-warren.md) revision, [ADR-021](adrs/021-file-system-hierarchy.md) revision, [brainstorm](brainstorm/2026-10-21_warren.md#follow-up-2026-10-21-ultra-functional), [internals](apps/warren.md)): templates (CV, cover letter, letter, report) and Save as template into a new `/home/Templates`; pictures (paste, drop, picker, camera; width, alignment, description) in the .warren, the .docx and the PDF, kept on .docx import; margins, orientation, page numbers and rich headers and footers with page fields; format version 4
- [x] Warren finalize (idea from LaxDOTexe) (2026-10-21, [ADR-059](adrs/059-warren.md) revision, [brainstorm](brainstorm/2026-10-21_warren.md#follow-up-2026-10-21-finalize), [internals](apps/warren.md)): alignment and underline; .docx import through mammoth; one body font per document (Inter, Burrow, `/etc/fonts`), embedded in the PDF; links; find and replace (Mod+F); format version 2
  - [x] Spelling error list (nspell, wave E), images, tables, page numbers
- [x] Warren wave C: tables, styles and colour (idea from LaxDOTexe) (2026-10-22, [ADR-059](adrs/059-warren.md) revision, [brainstorm](brainstorm/2026-10-21_warren.md#follow-up-2026-10-22-waves-ce), [internals](apps/warren.md)): tables with `@lexical/table` (insert by size, rows and columns, merge and split, header row, borders on or off, column widths by drag or presets, Tab between cells, tab-separated paste, a cell menu on right-click and a sheet on the phone), `w:tbl` in the .docx both ways and HTML tables in the PDF; a "CV (two-column)" template on a borderless table; a Styles panel for Normal, Title, Heading 1–3 and Quote stored per document and written to `styles.xml`; Title and Quote blocks; text colour and highlight; format version 5
- [x] Warren wave D: Markdown, slash menu, focus mode, ¶ marks (idea from LaxDOTexe) (2026-10-22, [ADR-059](adrs/059-warren.md) revision, [brainstorm](brainstorm/2026-10-21_warren.md#follow-up-2026-10-22-waves-ce), [internals](apps/warren.md)): Markdown shortcuts while typing with `@lexical/markdown`; `.md` opened from Open with and exported from the File menu, the Export group and `doc export --md` (GFM tables, pictures as data URLs); a "/" block menu at the caret, a sheet on the phone; focus mode with dimmed paragraphs and typewriter scrolling; ¶ marks drawn over the page, never printed
- [x] Warren wave E: version history, spelling list, writing help, comments (idea from LaxDOTexe) (2026-10-22, [ADR-059](adrs/059-warren.md) revision, [brainstorm](brainstorm/2026-10-21_warren.md#follow-up-2026-10-22-waves-ce), [internals](apps/warren.md)): snapshots on save and every few minutes in `/var/lib/apps/warren/history/<id>/`, thinned by day and week, with preview, a paragraph compare and an undoable restore; a misspelt-words list from an English Hunspell dictionary in a worker (`nspell`), fetched on first use and cached, with jump, suggestions, ignore, ignore all and a personal dictionary; on-device Rewrite (shorter, clearer, friendlier, more formal) and Summarise on desktop; comments with `@lexical/mark`, resolved and reopened, exported to Word's `comments.xml`; format version 6; 44 px touch targets in the toolbar, the slash menu kept inside the window and above the phone's keyboard line
- [ ] Habit Tracker (yes, not now)
- [x] Doc Scan (2026-10-27, [ADR-080](adrs/080-doc-scan.md), [brainstorm](brainstorm/2026-10-27_doc-scan-and-app-sheets.md), [internals](apps/doc-scan.md)): photograph pages at any angle, edges found automatically and fixed by dragging with a magnifier, Color / Gray / B&W, reorder, one PDF as a task; lends a `doc-scan::scan` sheet to other apps (ADR-079). Kit: `$kit/utils/perspective` and `QuadFrame` from Font Maker
- Later: Spreadsheet

### Media & Entertainment
- **ADR:** [ADR-009](adrs/009-app-ecosystem.md)
- ~~Series Tracker~~ dropped in the 2026-10-14 triage
- [x] Paint (2026-10-12)
- [x] Music Visualizer (2026-10-12)
- [x] Image Editor — crop, resize, rotate, flip, adjustments, save as (2026-10-14)
- [x] Recorder: mic, screen, camera and photos in one app (2026-10-14). Real microphone untested by the agents
- [x] Soundboard (user-loaded sounds) (2026-10-14)
  - [x] Trim and cut a pad's sound in the pad dialog, saved as a new WAV; pad images and any colour (2026-10-20, [brainstorm](brainstorm/2026-10-20_soundboard-trim.md)). `$kit/utils/audio` and `$kit/components/waveform`
  - [x] Pads from a part of a video: a video opens a trim sheet with the picture following the handles, saved as a WAV pad; Open with on videos (2026-10-21, [brainstorm](brainstorm/2026-10-20_soundboard-trim.md#follow-up-pads-from-a-video-2026-10-21))
  - [x] Keep selection in the trim editor: keep only the selected part (2026-10-21, [brainstorm](brainstorm/2026-10-20_soundboard-trim.md#follow-up-keep-selection-2026-10-21))
  - [x] Zoom and scroll the waveform with a time ruler, on desktop and touch (2026-10-21, [brainstorm](brainstorm/2026-10-20_soundboard-trim.md#follow-up-zoom-and-scroll-the-waveform-2026-10-21))
  - [x] Precise trim markers: thin lines with tabs outside the wave, relative drag, nudge buttons (2026-10-21, [brainstorm](brainstorm/2026-10-20_soundboard-trim.md#follow-up-precise-markers-2026-10-21))
  - [x] Compact editor layout on phones: zoom tray and help above the wave, one readout line, one action bar, sticky dialog footers (2026-10-21, [brainstorm](brainstorm/2026-10-20_soundboard-trim.md#mobile-layout-redesign-2026-10-21))
- [x] Format Lab (2026-10-18, [brainstorm](brainstorm/2026-10-18_format-lab.md)): one image as JPEG, WebP, AVIF and JPEG XL side by side, swipe compare, size, time, SSIM and a heatmap, per-format settings, save one or all; Inspect reads AVIF and JPEG XL headers; `convert` command. Codecs in `$kit/utils/codecs` (jSquash wasm in a worker); Media Preview decodes JPEG XL through it
  - [ ] Squash gaining AVIF and JPEG XL through the kit codecs; a shared swipe-compare stage for Image Tools › Compare and Format Lab
- [x] Shopping List (2026-10-19, [brainstorm](brainstorm/2026-10-19_shopping-list.md)): mobile-first lists for the store; tick and untick in place; in-store mode with big rows and wake lock; quantities parsed as typed ("2x mleko", "500 g moka"), suggestions and "buy again" from the purchase history that Clear done records; several lists with token colours, move items between them; read a list from a photo with Gemini Nano (AiService image input, [ADR-051](adrs/051-ai-image-input.md)) or PP-OCRv5 on onnxruntime-web (bundled, cached offline; replaced tesseract.js on 2026-10-19), with an optional crop, orientation fix, confidence filter and spelling snapped to history and a built-in grocery list, reviewed before adding; lists shared by multi-part QR with a review of every change (2026-10-20, [ADR-053](adrs/053-qr-data-transfer.md); replaced live WebRTC sync, [ADR-052](adrs/052-p2p-pairing-in-kit.md)), per-item newest-wins diff with 30-day tombstones; swipe to tick and delete, item editor, lists overview, All view, list icons (3.5.0); sort by date added or name, the date added in the item editor (2026-10-24, [brainstorm](brainstorm/2026-10-24_shopping-list-sort.md)); scan a list with Doc Scan beside the camera everywhere, through its sheet ([ADR-079](adrs/079-app-sheets.md)), and four achievements (2026-10-27, [brainstorm](brainstorm/2026-10-27_doc-scan-and-app-sheets.md), [achievements](brainstorm/2026-10-27_achievements.md)). Cards shares its list the same way. Data in `/var/lib/apps/shopping-list/lists.json`
- [x] Ask as the assistant (2026-10-20, [ADR-054](adrs/054-ai-assistant-over-shell.md), [brainstorm](brainstorm/2026-10-20_ai-assistant.md)): answers from app data by picking one switched-on read command (`ai: "read"`) with Gemini Nano, running it and phrasing the result; commands sheet with memory costs, chat memory meter, "Read …" chip, `ask` shell command; first wave Shopping List, Calendar, Quick Notes, Kanban, Work Hours, Time Since. Next: writes behind a confirm, a Linear-style corner panel with the focused window's context
- [x] Ask reads answers aloud, idea from LaxDOTexe (2026-10-26, [ADR-074](adrs/074-speech-service.md), [brainstorm](brainstorm/2026-10-26_ask-tts.md)): a `speech` service owns the browser's one speech queue (one speaker at a time, newest preempts, a closed window's speech stops), reads streaming text sentence by sentence and markdown without its symbols; Ask's speaker toggle beside Send reads answers as they stream, and every answer has Speak / Stop speaking; Settings › Speech picks the voice and speed with a Test button; `say` and `speech stop` in the shell. Next: a shortcut for `speech stop`, other apps speaking
  - [ ] Store aisle grouping, shell commands (`shop add`), syncing all lists: next session topics in the brainstorm
- [x] Cards (2026-10-19, [brainstorm](brainstorm/2026-10-19_cards.md)): loyalty card wallet, mobile first; every `BarcodeDetector` format plus number only, drawn by bwip-js (the app's own dependency, per-symbology imports) as theme-coloured SVG; per-format validation; scan by camera, photo, drop or paste; checkout mode with wake lock; pins, most used first, search; front/back WebP photos and notes in `/var/lib/apps/cards`; `Cards.zip` export and import, QR share of the list or one card (a link with the `import` prop); `card` prop opens a card at the checkout. Kit: `create_barcode_detector(formats)`, `detect_barcode()` and `CameraScan` report the format
  - [ ] Card widget for the desktop and phone home; shell commands (`card ls`, `card show`) if the prop proves too little
- [x] Video Tools: trim to WebM, Video → GIF, audio extraction, by play-and-capture with its own WebM muxer and colour quantizer; `video trim|gif|audio` (2026-10-17). Merge not built. Capture, encoder, muxer and sizing moved to `$kit/utils/video` (2026-10-20)
  - [x] Skip pauses (idea from lax) (2026-11-04, [ADR-092](adrs/092-skip-pauses.md), [brainstorm](brainstorm/2026-11-04_skip-pauses.md), [page](apps/video-tools.md#skip-pauses-skipts-jobsts104)): a Skip pauses switch on Clip and GIF with a sensitivity slider; frames compared at 160 px grey with the last kept frame, still stretches cut to one frame time on a running output clock; sound off while skipping; GIF estimate "up to", source → output length after saving; sensitivity in `/var/lib/apps/video-tools/settings.json`; `skip_pauses` prop, and Recorder's Save & remove pauses… on video takes. Next: keep narration (skip only still and silent parts), skipping live while recording
  - [x] MP4 output and output size (idea from LaxDOTexe) (2026-11-08, [ADR-100](adrs/100-video-mp4-output.md), [brainstorm](brainstorm/2026-11-08_video-mp4-and-size.md), [page](apps/video-tools.md#clip-jobsts-clip_steps-kit-videoencodets-videowebmts-videomp4ts)): Clip saves WebM or MP4 (H.264 through WebCodecs, AAC when the browser encodes it, else silent with a note; muxed by mediabunny, loaded only for MP4), at Original, 1080p, 720p or 480p by the short side, never upscaled; Skip pauses works with both; format and size remembered in `settings.json` v2, so Recorder's Save & remove pauses… opens with them; `video trim --format mp4|webm --size original|1080|720|480`; found by "duplicate frames", "remove pauses", "dedupe", "timelapse". Next: H.265 or .mov, adaptive thresholds
  - [x] Fit to a file size (2026-11-15, [brainstorm](brainstorm/2026-11-15_video-fit-size.md), [page](apps/video-tools.md#clip-jobsts-clip_steps-kit-videoencodets-videowebmts-videomp4ts)): Quality › Fit with a Max size in MB and an estimate; bitrate from the part's length with a 5% margin, sound dropped to 64 kb/s when it would take over 15%, size lowered from the Size pick to 1080/720/480p to keep Low's bits per pixel, video capped at High's; constant bitrate for Fit only; "Too long for N MB: trim to ~m:ss" disables Save; a file over the target is kept with a note; `max_mb` in `settings.json` v3; `video trim -m 20mb`. Next: a second pass on overshoot, Fit for GIF
- [x] Font Maker (2026-10-20, [ADR-055](adrs/055-font-maker.md), [brainstorm](brainstorm/2026-10-20_font-maker.md), idea from LaxDOTexe): handwriting to TrueType; draw each character with pen pressure on guides, or print a template, scan it (corner marks, homography) and trace over the guides; stroke expansion and a hand-written `.ttf` writer, live preview, `.fontmaker` files. Real phone photos of a filled sheet untested
- [x] Font Maker pen (2026-10-21, [brainstorm](brainstorm/2026-10-21_font-maker-pen.md)): line width per font, speed pressure for mouse and touch (Even / Speed), Edit spacing toggle with Reset to auto, Undo button and two-finger tap, character filmstrip, ghost letters, smoother slow strokes
- [x] App font and Burrow (2026-10-21, [brainstorm](brainstorm/2026-10-21_app-font.md)): Font Maker families (weights 100–900 from the line width, per-weight and italic redraws, slant), `.ttc` family, single-face and variable (`fvar`/`gvar`) export, Use as app font; Font Viewer opens `.ttc` and uses a font as the app font; Burrow, WebOS's own rounded monoline family drawn in Font Maker, ships built in and as a sample
  - [ ] GPOS kerning that varies by weight; auto-trace stays rejected (ADR-055), OTF/CFF closed ([brainstorm](brainstorm/2026-10-21_font-maker-kerning.md))
  - [x] Burrow's Bold ª and º: underline lowered and the line lighter so they no longer merge (2026-10-21, [brainstorm](brainstorm/2026-10-21_font-maker-kerning.md))
  - [x] Italic redraw per weight: Light Italic, Bold Italic and the rest each take their own redraw, every face in the picker; `.fontmaker` format 3; Burrow gets Light and Bold Italic `a` redraws that sit on the x-height and baseline (2026-10-21, [brainstorm](brainstorm/2026-10-21_font-maker-kerning.md))
  - [x] Kerning: a legacy `kern` table in every face, the variable fonts carrying their regular weight's pairs; auto kerning measured per face from the glyphs' side profiles, nothing stored; manual pair adjustments on top, stored in `.fontmaker` (format 3); tap between two letters in the preview for the − / + stepper, Reset and an Auto switch (2026-10-21, [brainstorm](brainstorm/2026-10-21_font-maker-kerning.md))
- [x] Birdseye (2026-10-20, [ADR-056](adrs/056-birdseye.md), [brainstorm](brainstorm/2026-10-20_birdseye.md), [internals](apps/birdseye.md)): box a moving subject and it stays still in the middle while the world moves; hand-written NCC tracker (2-level pyramid, 3× search, sub-pixel peak, slow template blend) as a task, lost frames on a confidence timeline, re-box from any frame, forward-backward smoothing, zoom, blur/black/theme-colour edges, optional Follow size; WebM export with the sound as a task. Open with for videos, no shell commands. 2026-10-21: re-acquire (search widens 3×, 5×, 8× while lost; the boxed template matched alongside) and a blob fallback against plain sky, "found by shape" on the timeline, after LaxDOTexe's real swallow clip
  - [ ] A detector to find the subject again after a loss, frame-exact demuxing, MP4 output: next session topics in the brainstorm
- [x] Motion Watch (2026-10-27, [ADR-082](adrs/082-motion-watch.md), [brainstorm](brainstorm/2026-10-27_motion-watch.md), [internals](apps/motion-watch.md)): watches a camera as a background job (keeps going with the window closed, one per browser, Resume after a reload); running-average detection on 160×120 grey with blobs, a lights filter, one sensitivity slider and a 16×12 zone grid; a WebCodecs pre-roll ring so each clip starts about 5 s before the motion and ends 5 s after; clips and a per-day `events.json` in `/home/Videos/Motion`, kept 7 days by default; a notification per event, a day timeline and clip list; phone layout with Dim and a wake lock. Chrome only
  - [ ] Phone as a remote camera over WebRTC (own ADR)
- [x] Glimpse (2026-11-05, [ADR-093](adrs/093-glimpse.md), [brainstorm](brainstorm/2026-11-05_glimpse.md), [internals](apps/glimpse.md)): a camera for throwaway double-check photos; frame-grab shutter with the JPEG and thumbnail encoded in a worker and writes queued; torch (on, one-shot flash), pinch and slider zoom, tap to focus and camera switch when the track reports them; turned to the device orientation; wake lock, camera released while hidden; each camera session a batch erased after 1 h, 24 h, 3 d or 1 w, on open and while open, orphan files swept; gallery by batch with names, full-screen viewer with swipe, pinch and wheel zoom, Save to Pictures and Extend. Data in `/var/lib/apps/glimpse/`
  - [ ] Erasing while Glimpse is closed (scheduler job), an HQ `takePhoto()` mode, a kit camera helper

### Utilities
- **ADR:** [ADR-009](adrs/009-app-ecosystem.md)
- [x] Color Tools ([ADR-072](adrs/072-color-tools.md), [brainstorm](brainstorm/2026-10-25_chromatics.md), [internals](apps/color-tools.md), 2026-10-25): one app, sections Pick (EyeDropper, picture or camera with a loupe, typed CSS, sliders in any model), Convert (70 models), Contrast (WCAG 2), Vision (CVD with severity), Harmony (schemes, ramp, steps), Palette (`.palette` files in Documents); owns the chromatics wrappers (`color-tools/color.ts`). Mix section and shell commands later
- [x] Colour Atlas ([ADR-073](adrs/073-colour-atlas.md), [internals](apps/colour-atlas.md), 2026-10-26): match a target with a different colour model's sliders each round (2 Familiar, 2 Perceptual, 1 Exotic), ΔE2000 scoring, collect all 70 models in a dex with each model's family, source, channels and route to sRGB, daily run in Game Hub, practice by tier or model
- [-] Boot-weight pass (owner, 2026-10-25, next as of 2026-10-26): budget raised 215 → 218 KB gz at 216.0, then 218 → 219 at 218.16 (Speech, Docs, Paste); find room in `core` and `main` before raising again. App Store stage 2 took manifests and app text out of boot: 218.7 → 164.2 KB gz, budget lowered to 167.2 (2026-10-26). `core` (143 KB gz) itself is untouched. Raised to 180 on 2026-10-27 at the owner's call (167.6 with Achievements, Background apps, App sheets)
- [ ] Kit colour picker on chromatics (OKLCH, theme swatches, eyedropper), replacing the 9 native `<input type="color">`; package moves to root; own grill
- [ ] Theme audit in Settings › Theme: WCAG of every token pair, CVD of the 17 tokens, optional whole-desktop CVD filter; own grill
- [ ] Color Mixing (owner's ideas notes, 2026-10-17): pick a target colour (camera or eyedropper), enter your paints, get mix ratios. Decided 2026-10-25: Mix section of Color Tools after v1, on the package's `Ryb` ranked by ΔE2000, labelled approximate; Kubelka–Munk only if it lands in the package
- [x] wget (owner's ideas notes, 2026-10-17): download a URL into OPFS as a task with progress, Cancel and Retry, `wget <url> [--to] [-o name]`. Only CORS-enabled hosts work. Owned by API Client (2026-10-17)
- [x] API Client (app wave 7, 2026-10-17): request builder (method, query, headers, JSON/text/form body), response view (status, time, size, headers, pretty/raw, images), Cancel, `.http` files (REST Client format) with Open with, download to files as a task, `http` and `wget` in the shell
- [x] RNG Tools — number, dice, coin, list, password (2026-10-12)
- [x] Lucky Rabbit ([ADR-103](adrs/103-lucky-rabbit.md), [brainstorm](brainstorm/2026-12-12_luck-app.md), [internals](apps/lucky-rabbit.md), 2026-12-12): one ritual per cast (Draw, Type, Tap, Shake, Breathe, Look) hashed with its timing to a SHA-256 seed, xoshiro128** into the kit's draws, copy a seed and replay it, editable sets with Loto, Eurojackpot and Vikinglotto to start, last 50 casts; one cast draws every set, each from its own generator, with every list's range beside its numbers (4.20.0). RNG Tools' draw presets and editor moved to `$kit`. Next: charging one seed from several rituals
- [x] Dev Tools — base64, hashes, URL, UUID, regex, JSON (2026-10-12)
- [x] Unit Converter (2026-10-12)
- [x] QR Code Scanner — camera + image file scanning (QR Reader, static-utils port)
- [x] Archive: zip read/write on native streams, "How it works" LZ77 view (2026-10-14). Runs on Tasks since 2026-10-16. Huffman stage in How it works (2026-10-17)
- [x] PDF Tools — merge, organize, split, sign (vector signatures from a signature pad), images ↔ PDF; pdf-lib + pdf.js, lazy (2026-10-15). pdf.js worker not precached yet
- [x] Diff on `@codemirror/merge` (2026-10-14)
- [x] Hex Viewer (2026-10-17): windowed rows for any size, `hexdump`, in Open with for every file (`tools: ["*"]`, ADR-018 revision)
- [x] Font Viewer (2026-10-17): native `FontFace`, default for font files. WOFF2 shows no names or axes (Chrome has no Brotli `DecompressionStream`)
- [x] Image Tools › Fit under a size (2026-10-22, [brainstorm](brainstorm/2026-10-22_image-fit-and-convert.md), [ADR-064](adrs/064-kit-encoder-table.md)): one image under an upload limit (presets 500 KB–8 MB or custom, decimal units), Keep/JPEG/WebP/AVIF/JPEG XL, optional max side, quality by binary search then scaling, before/after swipe, Save / Save as / Copy, as a task with Cancel; `image fit`, `squash --under`. Image Tools › Convert: one image in all twelve formats the kit writes, size and change per card, warnings, Save each or all as a zip, one task with a sub-task per format; `image convert-all [--zip]`. Encoders moved into one kit table with new TIFF, QOI, TGA, PPM and 32-bit BMP writers
- [x] Image Tools › Patch (2026-10-17): restore marks an edit tool stamped, from the original; diff regions, auto-align offset and scale, colour matching, no shell. Phone layout, pinch zoom and pan, zoom to a change (1.19.1) ([brainstorm](brainstorm/2026-10-17_app-wave-6.md))
- [x] Test image and test PDF generators in Image Tools and PDF Tools, `testimg` / `testpdf` (2026-10-17). Owner's call: `FilesService.write_stream(path, chunks, { signal })` so multi-GB files stream to disk instead of collecting in Blobs (~2 GB peak memory, double disk use while writing today)
- [x] Web App (2026-10-17): `.webapp` files (name, URL, optional icon) open a site in a sandboxed iframe; Add web app saves one to the desktop with the favicon as an `<img>`; a site that refuses framing gets a "Not loading?" screen and an Open in a tab hint, since cross-origin can't be detected; `webapp add <url> [-n]`. Desktop icons stay the generic file icon (per-file icons would be a core change)
- [x] P2P Transfer — WebRTC, QR-code signaling (no room codes: no server), resume (2026-10-13, [ADR-032](adrs/032-p2p-transfer.md), [brainstorm](brainstorm/2026-10-13_p2p-transfer.md))
  - [x] Files by light (2026-10-21, [ADR-060](adrs/060-files-by-light.md), [brainstorm](brainstorm/2026-10-21_light-transfer.md)): a By light mode sends one file up to 2 MB with no network, as animated QR codes on a systematic LT fountain code (`$kit/utils/light`); Steady / Fast speeds, estimated time, SHA-256 checked, saved to Downloads
  - [ ] Text chat during a transfer: short messages over the open data channel, shown as a side thread (owner's ideas notes, 2026-10-17)

### Algorithms
- [x] Algorithm visualizers (owner, 2026-10-18; built the same day, [brainstorm](brainstorm/2026-10-18_algorithm-visualizers.md)): the Algorithms app, a learning platform with 90 algorithms and structures in 12 groups (sorting, trees, graphs, data structures, compression, strings, searching, dynamic programming, backtracking, math, geometry, OS concepts). One snapshot-step engine; every step narrated, pseudocode lit, live counters, one legend; playground with typed / random / preset inputs, drawn graphs and points, parameters, and operations that animate only what they add; SVG views with pan and pinch, canvas for big sorts; `.algo` files, solo links with input, `algo list` / `algo`. LZ77 ports the owner's gist (with its look-ahead fix)
- [x] Algorithms follow-ups (2026-10-18, [brainstorm](brainstorm/2026-10-18_algorithm-visualizers.md#follow-ups)): red-black and B-tree delete; Boyer–Moore good-suffix rule; full Bentley–Ottmann (sorted active set, intersection events); arithmetic coding; Huffman coding with bit output under Compression (the tree is under Trees); a keyboard path for the graph and points editors (arrow keys to move, Enter to connect). Bentley–Ottmann sits beside the simple line sweep; Huffman coding reuses the Trees module's tree build; the editors got Add node / Add point buttons as the keyboard way to add

### static-utils Ports
- **ADR:** [ADR-009](adrs/009-app-ecosystem.md)
- **Brainstorm:** [2026-10-11 App ports](brainstorm/2026-10-11_app-ports.md). Outputs saved into OPFS (`pick_save`, folders for multi-file), native APIs instead of gifuct-js/jszip; QR uses `BarcodeDetector` with a lazy jsqr fallback
- [x] Image Tools — Remove background, Join, Trim, Split, Sprites in one app with sections and `image tools|trim|split|join|unbg` commands (2026-10-15, [brainstorm](brainstorm/2026-10-15_image-tools.md)). Replaces the separate Image Crop, Background Remove, Image Concat, Image Split and Sprite Extractor ports
- [x] GIF Player (`ImageDecoder`)
- [x] Hopsprite — indexed pixel art and animation editor: layers, timeline, onion skin, tags, `.hopsprite` JSON with RLE cels, SVG, animated SVG (SMIL) and hand-written GIF export on Tasks (2026-10-16, [ADR-039](adrs/039-hopsprite.md), [brainstorm](brainstorm/2026-10-16_hopsprite.md))
- [x] Hopsprite UI and performance pass — canvas-first layout, filmstrip of thumbnails, side panel for colours and layers, resizable and foldable panels, dirty-rect drawing, cached frame composites, faster open (2026-10-16, [brainstorm](brainstorm/2026-10-16_hopsprite.md#ui-pass))
- [x] QR Reader (`BarcodeDetector`; covers the "QR Code Scanner" utility)

### File Associations
- **ADR:** [ADR-018](adrs/018-file-associations.md), [ADR-019](adrs/019-system-dialogs.md)
- **Brainstorm:** [2026-10-11 File Associations](brainstorm/2026-10-11_file-associations.md)
- **Status:** Done (2026-10-11)
- [x] `associations` manifest field (extensions + MIME patterns)
- [x] `FILE_PROPS` (`{ path }`) + `FilesService.get_file(path)`
- [x] `AppsService.open(path, { anchor })` with specificity tiers
- [x] DialogsService + dialogs host (native `<dialog closedby="any">`, anchor positioning)
- [x] "Open with" dropdown with "Always use" checkbox
- [x] `file_defaults` in persisted settings
- [x] File Explorer: double-click / Enter on files
- [x] Text Viewer app (`text/*` + common text extensions)
- [x] Media Preview port (image, video, audio)
- [x] PDF Viewer app (native browser viewer in an iframe)

---

## Open bugs

- [x] **Windows stranded off-screen after the browser shrinks** (inbox, 2026-10-12). Fixed with options 2 + 4: titlebars stay reachable on resize, and Alt+Shift+G / desktop menu "Gather windows". `clamp_bounds` runs on restore and since 0.14.0 on open, never on container resize ([windows.md](system/services/windows.md) Known gaps). Maximized and snapped windows already re-fit: they're CSS percentages of the container. Options, lightest first, **owner's call**:
  1. Clamp stored bounds on container resize. Simple, but permanent: growing the browser back leaves windows squeezed.
  2. Keep a grab handle reachable: clamp only so N px of the titlebar stays on screen (macOS/Windows). Size untouched.
  3. Render-time clamp: display = clamp(stored, container); stored bounds change only on drag, so growing back restores the layout. Needs a stored vs displayed split.
  4. Recovery action ("Gather windows" in a taskbar menu or a shortcut). Combines with 2.

## Open owner calls (2026-10-26)

Decisions waiting on the owner from the Speech, Docs and Paste builds. Nothing here gets built before the answer.

- [ ] Paint and Hopsprite paste: a pasted image opens as a new file, or lands as a selection in the open one ([brainstorm](brainstorm/2026-10-26_paste.md))
- [ ] `cat notes.md | say` reads the markdown symbols aloud: the shell `say` has no markdown option yet ([ADR-074](adrs/074-speech-service.md))

Not checked yet (needs a real device or the owner's eyes):

- [ ] A real phone's clipboard permission prompt (Paste… in the picker, Ctrl+V)
- [ ] The file picker inside a popped-out mini window (ADR-043)
- [ ] Docs in the light theme; Docs pinch-zoom on a real device
- [ ] Speech with real voices on a phone
- [ ] The README banner in GitHub's light theme

## Known bugs (system reference pass, 2026-10-11)

Found while writing `docs/system/`. Details and file:line on each page's "Known gaps".

- [x] Version: production always reports an update, because `version.json` is stamped after the bundle ([version.md](system/services/version.md))
- [x] Version: VitePWA service worker runs, though ADR-004 rejected one (kept as a PWA, ADR-004 revised; `apply_update` keeps the SW)
- [x] Kernel: a failed `init()` leaves the splash up forever, and services that did init are never destroyed ([kernel.md](system/kernel.md))
- [x] Windows: clicking the titlebar of a maximized or snapped window restores it (no move threshold) ([window.md](system/shell/window.md))
- [x] Windows: viewport and container coordinates are mixed, so windows shift when the taskbar is top or left
- [x] Windows: initial size ignores `constraints`, `max` is never read
- [x] Windows: a minimized window can stay focused, which puts dialogs at 0,0
- [x] Windows: clicking an input in a background window doesn't raise it
- [x] Taskbar: a minimized, unfocused window needs two clicks to restore
- [x] Desktop: items are dropped when the grid shrinks; the drag ghost has no width (`px` missing)
- [x] Notifications: progress toasts hide after 5 s while the work is still running
- [x] App storage: `remove()` doesn't affect a live `persisted()` cell, so the next change writes the value back
- [x] Associations: dotfiles like `.env` never match
- [x] Files: `directory(path)` without a handle ignores the path; uploads return original names after auto-rename
- [x] Settings app: Reset doesn't clear `file_defaults`; the colour picker writes hex, not OKLCH
- [x] Code hygiene:
  - `AppsService implements AppsService` (implements itself)
  - `children: any` in `window-content`
  - `$inspect` and `console.log` leftovers

---

## P4 — Infrastructure & Polish

### Testing
- **ADR:** [ADR-027](adrs/027-testing.md)
- [x] Testing setup (Vitest: `unit` in Node, `browser` in Chromium; no component tests)
- [x] Unit tests for core utilities and services (helpers, parsers, opfs, FilesService, DirectoryHandler, Version, Session; more as services change)
- [ ] Integration tests for app launching and file operations
- [ ] Playwright browser tests in CI (deferred by owner)

### Error Handling
- [ ] Error handling strategy
- [x] Error boundaries for app crashes (per window, Restart app / Close window, error toast)
- [x] Browser support check (2026-10-23, [ADR-067](adrs/067-browser-support-check.md), [brainstorm](brainstorm/2026-10-23_browser-support.md), [compat](system/compat.md)): `src/boot.ts` probes 61 non-baseline web features before WebOS loads and shows a plain-DOM warning grouped Won't start, Shell, Apps, Cosmetic, with missing vs "may misbehave" (engine older than where the feature works the way WebOS uses it) and the version to update to; Don't show again until something new breaks; a solo link checks only its app; Settings › About › Browser support and the `compat` command list everything. Boot 182.0 → 189.3 KB gz

### Performance
- [x] Lazy loading for apps (dynamic imports via `component()`), per-platform shell chunks, lazy service shell command bodies and dialogs boot doesn't show ([ADR-036](adrs/036-boot-loading-screen.md))
- [x] Boot loading screen with progress; the shell, desktop widgets and session apps start loading during boot (ADR-036). Entry chunk 269 → 164 KB gz
- [ ] Virtual scrolling for large lists (file explorer, game hub). Explorer got `content-visibility` and reused row objects instead (2000 files: add one 170 → 8 ms); windowing is the owner's call
- [x] Performance pass (2026-10-17, [brainstorm](brainstorm/2026-10-17_performance-pass.md)): state writes debounced 300 ms and skipped when unchanged (20 focus clicks: 20 → 1 writes), only the focused window named for view transitions (minimize with 10 windows ~130 → 67 ms frames), Recorder meter and Lunar Lander readouts stop forcing layout, persisted cells don't rewrite on open. Left: element-scoped view transitions; Minesweeper per-cell state for huge boards
- [ ] Performance targets: <100ms interaction, <3s initial load. Throttled cold first visit is ~3.2 s, ~0.8 s of it the Inter preload
- [x] Lazy app metadata ([ADR-049](adrs/049-lazy-app-metadata.md), done 2026-10-18, 3.0.0). Lazy `shell` shipped in 2.0.0. `description`, `keywords`, `pitch` and `authors` moved to a lazy per-app `meta.ts` in one `app-meta` chunk, prefetched on idle (`meta_ready`, `meta(id)`); `props` stay eager; Algorithms `section` validated in-app; ADR-048 shims removed. Entry chunk 168.2 → 154.4 KB gz. Follow-up: AppsService owns `listings()`, `author` / `license` / `repository` deprecated for 4.0

### Scoped app dependencies
- [x] Scoped node modules for apps: an app declares its packages in its own `package.json`, Bun workspaces with the isolated linker keep them out of core and other apps ([ADR-045](adrs/045-scoped-app-dependencies.md))

### App kit layer
- [x] App-only helpers moved out of core into `src/lib/kit`, imported as `$kit` (2026-10-18, [brainstorm](brainstorm/2026-10-18_app-kit-layer.md), [ADR-048](adrs/048-app-kit-layer.md)): history, qr, qr-scan, exif, image (with image-format), components/code and games. Zip stays core. `DailyRank` moved into core's `apps/type.ts`. Core never imports `$kit` (`kit-boundary.test.ts`); the kit is stable like core (app-api.md `$kit` section, pinned by `app-api.test.ts`); the old stable paths `$lib/core/games` and `$lib/core/utils/image` were re-export shims until 3.0, removed in 3.0.0 (ADR-049)

### Custom app icons
- [x] Custom icon per app, drawn in the house line style; the Phosphor app icons are gone (2026-10-17, [brainstorm](brainstorm/2026-10-17_app-wave-7.md#decided-app-icons), [foundations](design/foundations.md#app-icons)). Boot entry 186.4 → 159.0 KB gz. Was: a skill (or script) that generates a custom icon per app in the lilBunnyRabbit brand style instead of a stock Phosphor glyph (owner, 2026-10-17). Open questions: output format (Svelte SVG component like the logo, sized for 16–64 px and the mobile home grid), theme tokens or fixed brand colours, how it fits the manifest `icon` field and the boot budget (every manifest icon ships in the boot chunk: Crack the Code's Phosphor icon alone is ~0.7 KB gz), and whether Style Guide shows the set

### Code quality pass (2026-10-15, 0.37.0)
- **Brainstorm:** [code quality pass](brainstorm/2026-10-15_code-quality-pass.md)
- [x] Fork test: deleting `src/lib/apps/user` leaves check at 0 errors, a working build, passing tests and a booting desktop and mobile. Zip engine moved to `core/utils/zip`, default widgets come from the `default_widget` manifest flag, core tests use a test-only app
- [x] Phosphor `thin`/`light` weights stripped at build, Inter preloaded
- [x] `BaseWindowsService`, `FileListHandler`/`DesktopHandler` pointer handlers, shared helpers (`files/path`, `History`, `date`, `live_file`, `confirm_discard`, games `grid`/`direction`, `CameraScan`)
- [x] App pass: tickers gated on visibility, debounced saves, Nonogram worker, Paint patch undo, camera/mic/bitmap leaks, CSV Viewer paging, Text Editor keystrokes
- [ ] Owner's call: Inter preload costs ~0.8 s on a slow first visit (keep, drop, or `font-display` only)
- [ ] Owner's call: `<link rel="modulepreload">` for platform chunks (needs a build hook)
- [ ] Owner's call: windowed rendering for long lists; `getFile` metadata cache for Explorer
- [x] Owner's call: session-save cadence (debounced 300 ms, 2026-10-17); desktop widgets covered by windows keep ticking (left as is: ~3 ms/s)
- [ ] Owner's call: `TextDraft` is duplicated in Kanban and Work Hours: move to core?
- [ ] Owner's call: `CameraScan` lives in core utils; keep there or move to an app-shared spot
- [ ] Owner's call: Recorder keeps chunks in RAM (stream to OPFS = persistence decision); QR Reader history into `storage.file`
- [ ] Owner's call: a `$docs` alias (Settings › Roadmap and markdown-pdf use long relative imports)
- [ ] Diff: undo history is lost when the window crosses the split/unified width (keeping it broke the automatic switch)
- [x] Minesweeper and Nurikabe have no `daily` command (`minesweeper daily [day]`, `nurikabe daily [day]`). Sudoku, Kakuro, Futoshiki and Word Search take `daily` too and still have no command
- [x] Activity Monitor's Windows section shows "—" on mobile (the mobile window body had no `data-window-id`)
- [-] `state_proxy_equality_mismatch` warning in Terminal and some games: Terminal fixed (the running `Run` held in deep `$state`, compared to the raw handle). Not reproduced in any game on 2026-10-16 (every game fuzzed: board clicks, toolbars and menus, reload, daily)

### 1.0 release (shipped 2026-10-15)
- **Brainstorm:** [1.0 release](brainstorm/2026-10-15_v1-release.md)
- [x] Fork test in CI (delete `src/lib/apps/user`, check + build + unit tests)
- [x] App API frozen: `docs/system/app-api.md` + export pin test
- [x] Boot budget: entry chunk <= 190 KB gz (was 180 until 2026-10-17), CI gate
- [x] Backups (ADR-037): `BackupService`, Settings › Backup, `backup` commands
- [x] Tasks service (ADR-013): after 1.0, additive (shipped 1.3.0)
- [x] Unguarded web API calls fixed (2026-10-23, 3.60.1, [brainstorm](brainstorm/2026-10-23_browser-support.md#unguarded-calls-decided-fix-all-after-the-screen-ships)): `on_idle` for the boot-path `requestIdleCallback` (Safari), Save to disk through downloads without the Save dialog (folders hidden without a folder picker), P2P Share only with `navigator.share`, ImageDecoder checks (GIF Player message, Hopsprite first frame), `caretRangeFromPoint` and `getCoalescedEvents` fallbacks, canvas filters by hand where `ctx.filter` is ignored (`$kit/utils/filter`: Image Editor export, Image Tools patch, Birdseye edge), Moonrabbit's photo type from the bytes, Cards' hand-written 1D decoder (`$kit/utils/linear-barcode`: EAN/UPC, Code 128, Code 39)
- [x] Releases posted to Discord (2026-10-21, [brainstorm](brainstorm/2026-10-21_discord-releases.md)): an `announce` job after a successful deploy posts every changelog entry newer than the latest `v*` tag as one embed each, then tags the newest; waits on the owner's webhook secret

### PWA & Offline
- [x] Service Worker (VitePWA + Workbox precache, ADR-004 revision)
- [ ] Cache strategies (cache-first for assets, network-first for version check)
- [x] Apps on demand, offline by choice (2026-10-22, [ADR-065](adrs/065-apps-on-demand.md), [brainstorm](brainstorm/2026-10-22_on-demand-apps.md)): the service worker precaches only core and system apps (305 files instead of 844), user apps load on demand into a per-build cache; Settings › Offline and Keep offline pick apps that download after every update as a task; the launcher dims unsaved apps while offline. `OfflineService`
- [x] ~~App icons as files~~ (2026-10-22, [ADR-066](adrs/066-app-icons-as-files.md)): shipped in 3.59, reverted 2026-10-24 in 3.61 (the placeholder squares bothered the owner); icons are components in the manifest again and app text (ADR-049) loads at boot, preloaded with `main`
- [ ] Background sync for queued operations
- [x] Install prompt customization (`install.svelte.ts`, introduction and Settings › About)
- [x] Service worker fixes on `generateSW` (2026-10-22, [owner calls](brainstorm/2026-10-22_owner-calls.md)): Burrow fonts at content-hashed URLs, mammoth cached on first use instead of precached, import-map identity without `\0` and queries, "Update and reload" reloads when the browser already installed the update. Parallel install declined
- [x] Update screen progress (2026-10-21, [brainstorm](brainstorm/2026-10-21_slow-updates.md)): files done of the total and elapsed time while the new service worker installs, read from Cache Storage; "Still downloading…" with Restart now after 8 s; automatic fallback on a 20 s stall or after 120 s; `registration.update()` timeout
- [x] Stable chunk names across deploys: left as is (owner, 2026-10-15). Measured: the build stamp (`__VERSION_INFO__` in VersionService, entry chunk) renames 278 of 305 chunks on every deploy even with no code change, and a core change renames every app under any hashing option, because Rollup folds `import()` targets into the importer hash. Options were: `manualChunks` (+82 KB gz boot: barrels pull icons and the kit in), an unhashed `boot-data.js` (stale pairing under Pages max-age=600), or keeping old assets on Pages across deploys. The 1.2.0 update offer covers failed loads
- [x] Smaller updates: shared `core` chunk without the app registry or build stamp (done 2026-10-21, 3.21.0, [brainstorm](brainstorm/2026-10-21_slow-updates.md), ADR-036 revision). An app change or version bump renames 17 precached files (~0.35 MB) instead of 606 (5.65 MB); boot 170.5 KB gz in three chunks. Any OS change still renames every app
- [x] Smaller updates for OS changes: chunks import `core` through an import map in `index.html` (done 2026-10-21, 3.26.1, [brainstorm](brainstorm/2026-10-21_slow-updates.md#follow-up-2026-10-21-core-changes-still-rename-575-files), ADR-036 revision). A core change renames 17 precached files instead of 583

### Workers Service
- Deferred until an app needs a worker; then it also feeds a Workers tab in Activity Monitor ([brainstorm](brainstorm/2026-10-11_app-ports.md))
- [ ] Web Worker pool for CPU-heavy operations
- [ ] WASM module loading in workers (compression, image processing)

### Accessibility
- [ ] Keyboard navigation for all features
- [ ] ARIA labels and roles
- [ ] Focus management (window focus, modal focus trap)
- [ ] High contrast mode
- [ ] Screen reader testing

### Mobile Support
- **ADR:** [ADR-016](adrs/016-mobile-support.md)
- **Brainstorm:** [2026-02-01 Mobile Support](brainstorm/2026-02-01_mobile-support.md)
- **Status:** In progress. Core shell done 2026-10-12 ([brainstorm](brainstorm/2026-10-12_mobile-shell.md))
- [x] Platform detection utility (runtime-once, `kernel.platform`, `?platform=` override)
- [x] Shell-level split (`os.svelte` → `<DesktopShell>` / `<MobileShell>`)
- [x] Shared base interface: `WindowsService` (base) / `DesktopWindowsService`
- [x] `MobileWindowsService` (fullscreen, every app mounted, home = nothing focused)
- [x] `MobileDesktopService` (ordered pages, dock, `/var/lib/desktop/home-layout.json`); `DesktopService` base by name + `DesktopFolder`
- [x] Mobile shell components (fullscreen apps, live-card switcher, paged home, dock, app drawer, long-press menu; drag removed 2026-10-13)
- [x] Navigation: three-button bar (gestures rejected: device edges)
- [x] Back: apps claim it with `window.on_back` ([brainstorm](brainstorm/2026-10-12_mobile-apps-pass.md))
- [x] OS back gesture through history (2026-10-14, `ui.back()` + guard)
- [x] Home icon drag, back in an edit mode with `touch-action: none` (2026-10-19); still to check on the Samsung phone
- [x] Apps pass: every app at phone width, touch paths for File Explorer, Media Preview pinch, Sprite Extract, QR via `jsqr`
- [x] Dock reorder, menus as bottom sheets, `pointer-coarse:` kit sizes
- [x] Swipe down to dismiss every bottom sheet: menus, dialogs and window sheets docked to the bottom, the app drawer, in-app sheets and game stats panels; one `swipe_dismiss` attachment and a kit `Grabber` (2026-10-22, [mobile](system/shell/mobile.md#swipe-down-to-dismiss)); a swipe on a confirm or save-changes sheet is Cancel (`swipe_cancels`, 3.57.0)
- [x] List home, Niagara-style (2026-10-25, [brainstorm](brainstorm/2026-10-25_niagara-home.md), 3.69.0): clock, Recent rows, pinned entries and widgets in one list, All apps row; a letter rail that shows the held letter's apps in place and fills in the rest on release; the full list is `UiOverlay.LAUNCHER` with the old drawer's filter; widgets resize in height in edit mode; the app drawer, dock and pages are gone, a saved dock migrates to the end of the home order. Rail scrub still to check on the Samsung phone
- [x] Hold to edit the phone home, iOS-style (2026-10-25, 3.69.1): holding any entry or widget opens edit mode and the same touch drags it; items jiggle, drag whole with neighbours stepping aside and autoscroll at the edges, a remove badge, tap for the menu (Move up/down for keyboards), a corner handle resizes widgets; the gesture runs on cancelled touch events so Samsung Internet can't take it as a scroll. Still to check on the Samsung phone
- [x] Phone home in pages (2027-01-01, 4.31.0, [ADR-106](adrs/106-mobile-home-pages.md), [brainstorm](brainstorm/2027-01-01_mobile-home.md)): screens of icons and widgets swiped sideways, each arranged by the user, drag across screens, widgets resized in width and height; a search bar on every screen that opens the keyboard at once, with recent apps, favourites and all apps A to Z under it; Add apps ticks several at once; old pins kept in order. Later: app folders, swipe down for search, dragging out of the app list. Still to check on the Samsung phone
- [x] Conditional service registration in `init.ts`
- [ ] Virtual keyboard handling
- [ ] Touch gesture support

### SEO & Social
- [-] Open Graph meta tags: static ones in `index.html` with `og.png`; per-route ones need a build step per solo link
- [x] Twitter card support (`summary_large_image` in `index.html`)
- [ ] Demo mode preview images

### Usage analytics
- [x] Google Analytics with consent ([ADR-070](adrs/070-usage-analytics.md), [brainstorm](brainstorm/2026-10-25_analytics.md)): gtag loads only after Allow, `app_open` per launch (app, mode, platform), asked once after the Restore answer and the intro, Settings › About › Share usage stats

### CI/CD
- [-] GitHub Actions build pipeline (check, unit tests, build on push to master; no PR trigger)
- [ ] Automated testing on PR
- [x] Automated deployment to GitHub Pages (`deploy.yml`: check, build, deploy on push to `master`)
- [x] Version tagging: CI tags the newest `v*` after a deploy (`scripts/discord-release.ts`)
- [x] Pipeline status in Settings › About and `ci status` (newest master run and its jobs, public GitHub API, no token; [brainstorm](brainstorm/2026-10-22_ci-status.md))

---

## Needs Brainstorm

Owner-requested topics. Each needs a design session (brainstorm log, then an ADR) before any code. Agents: don't implement these, grill the owner.

- [x] **Multi-window sync.** Done 2026-10-12: each `DirectoryHandler` watches revisions ([brainstorm](brainstorm/2026-10-12_explorer-sync.md)). Cross-tab sync is a separate item under Files.
- [x] **Testing strategy.** Done as [ADR-027](adrs/027-testing.md).
- [-] **Portfolio** (owner, 2026-10-22, [brainstorm](brainstorm/2026-10-22_portfolio-app.md), [internals](apps/portfolio.md)): the owner's portfolio as an app, entered by the solo link `#/solo/portfolio`; content as typed records with ok/draft status; since 2026-10-23 the app is the lab's split A (Terminal rail): a terminal that tours five tiled windows (Who I am, Work, Projects with animated graphics, How I build lighting its evidence, Contact), a `section` prop and `portfolio [section]`; the concept apps, the lab and the desktop prototype are deleted; `whoami`, App Library highlights, a "Meet the maker" intro interest, a Getting started topic; `kernel.mode` made stable. Since 2026-10-24 the drafts are signed off and `/portfolio` on Pages redirects to the solo link. Open: a CV download (the cv repo's export still carries never-publish material, so none ships), the visual backlog in the brainstorm
- [x] **Background scheduler** (owner, 2026-10-14; [ADR-062](adrs/062-background-scheduler.md), [brainstorm](brainstorm/2026-10-21_background-scheduler.md)). Alarms, timers, Pomodoro phases and Calendar reminders only fire while that app's window or widget is alive. Service core done 2026-10-21: registry, one leader tab, OS notifications through the service worker with command buttons, missed summary, Triggers when flagged, `sched` commands, Settings › Notifications ([scheduler](system/services/scheduler.md)). Clock alarms and timers and Recipe Box cook timers moved onto it 2026-10-21 (they ring with their window closed; button commands `alarm snooze|stop`, `timer restart`, `recipe timer stop`). Pomodoro moved onto it 2026-10-21 (a phase end rings with the window closed, Start/Skip buttons, a missed phase waits paused with when it ended), and the scheduler now plays the chime for alarms, timers and phases. Apps can run code when their job fires (`define_app({ on_fire })`), so Pomodoro counts and chains phases with nothing of it loaded; jobs can be `silent`, and Pomodoro's Sound switch is back (2026-10-21). Calendar reminders moved onto it 2026-10-21: they arrive with Calendar closed and open Calendar on the event's day. Jobs can fire a lead time ahead of each occurrence (`before`), so a Calendar reminder is the event itself and reminders late in the month or around 29 February are no longer refused (2026-10-22, [owner calls](brainstorm/2026-10-22_owner-calls.md)). No timer while every job is switched off (2026-10-22, [owner calls](brainstorm/2026-10-22_owner-calls.md)).
- [-] **AI-native apps** (owner, 2026-10-20, [ideas](brainstorm/2026-10-20_ai-native-apps.md)). Apps that couldn't exist without Gemini Nano, not existing apps with an AI button. Owner picks which to build; each gets its own grill (shell question included). Open call: which ideas are too close to "AI bolted on" (ADR-054). Phones decided in [ADR-061](adrs/061-ai-games.md): AI apps open there and show the kit `AiGate`'s unavailable screen; a desktop-only manifest flag is deferred
  - [x] Taboo: describe a word without the banned ones; the AI guesses (S, research pick #1). Built as Unsaid ([ADR-061](adrs/061-ai-games.md), [internals](apps/unsaid.md))
  - [ ] Twenty Questions: the AI holds a secret, answers yes / no / sometimes / unknown (S)
  - [x] Sketch Guess: you draw, the AI guesses from snapshots (M, research pick #2). Built as Doodlehop ([ADR-061](adrs/061-ai-games.md), [internals](apps/doodlehop.md))
  - [x] Alibi: question an AI suspect, find the lie (M). [ADR-061](adrs/061-ai-games.md), [internals](apps/alibi.md)
  - [ ] Pocket Dungeon: text adventure, code runs the world, AI parses and narrates (L, research pick #3)
  - [ ] Emoji Rebus: guess or make emoji puzzles; Game Hub daily (S)
  - [ ] Café Talk: role-play language practice with corrections (M, needs Proofreader API)
  - [ ] Voice Inbox: speak a thought, filed as todo, idea or event (M, needs audio input)
  - [x] Night Journal, built as Moonrabbit without AI ([brainstorm](brainstorm/2026-10-22_moonrabbit.md), [ADR-063](adrs/063-moonrabbit-journal.md), [internals](apps/moonrabbit.md)): encrypted journal, master phrase and recovery code, passkey, Carrot patch and PIN quick unlock, auto-lock, today box, templates, prompt, photos, search, several journals, export, reminder; mood tap, activities, energy and sleep, calendar heat map, Year in Pixels, mood chart, activity correlations, On This Day, live formatting, adding while locked (widget and capture box); quick unlock offered at first run and after a phrase unlock, rename and delete from the lock screen and settings; uninstalling with its data deletes the device store (`on_uninstall_data`, 2026-10-22), and the typed-name delete step is red
  - [ ] Photo Bingo: webcam scavenger hunt (M)
  - [ ] Receipt Box: receipt photo to a spending table, totals checked (M; overlaps Shopping List photo reading)
  - [ ] Whiteboard Snap: photo of a board to clean Markdown (S; overlaps photo reading)
  - [ ] Quiz Me: text file to a multiple-choice quiz (M; maybe a shell filter instead)
  - [ ] Tone Dial: rewrite with formality, length and warmth sliders (S, needs Writer/Rewriter; maybe a shell filter)
- [x] **Forms by link** (owner's ideas notes "Auto Savable", 2026-10-17; answer codes 2026-10-18, [brainstorm](brainstorm/2026-10-18_forms-answer-codes.md): form id stamped on share, answer codes pasted in Forms or `form answer` save beside the form, Summary tab, forms home). Build a checklist or form, Copy link puts it in the URL; the other person fills it in and sends back a reply link; opening it merges the answers into your `.form` file. Open: compressed deep-link props (CompressionStream + base64url) and link length limits change the router's prop shape (ADR-010)
- [x] **Window extraction** (owner, 2026-10-16). Done as [ADR-043](adrs/043-window-extraction.md) ([brainstorm](brainstorm/2026-10-16_window-extraction.md)): Document Picture-in-Picture only, desktop-only `ExtractService`, any app, frame hidden and taskbar item marked, the window's sheets, menus and dialogs inside the mini window, disabled while dirty, `win pop` / `win back` + Alt+Shift+P. Built 2026-10-16. Left: OS shortcuts inside the mini window, keeping in-memory state across the move, `window.open` popups after cross-tab sync
- [x] **Backup system** (owner, 2026-10-14). Done as [ADR-037](adrs/037-backups.md): one zip of `/home`, `/etc`, `/var/lib` and `app.*` localStorage, picked per area, saved to the device; restore replaces the areas it holds and reloads ([brainstorm](brainstorm/2026-10-15_v1-release.md)).
- [x] **App showcase** (owner, 2026-10-18, [brainstorm](brainstorm/2026-10-18_app-showcase.md)). Done 2026-10-18: a Showcase view in the App Library (`view` / `app` props, `#/solo/app-library?view=showcase` to share), manifest `pitch` (`{ problem, solution }`) written for all 76 apps, story cards by category with Open / Get and Copy solo link, a detail with preview and every highlight.
- [x] **New-app announcements and app history** (owner, 2026-10-16). Done as [ADR-038](adrs/038-app-announcements.md): changelog lines tagged with app ids and an `introduces` list per release (backfilled for every app), a new-app announcement after the Restore answer, manifest `highlights` / `preview`, App Library History section, Recently added / updated sort and session-only New / Updated badges, `changelog --apps` ([brainstorm](brainstorm/2026-10-16_app-announcements.md)).
- [ ] **Service worker features for the App Store** (owner, 2026-10-26, [findings](brainstorm/2026-10-26_service-worker-features.md)). Update WebOS and installed apps while it's closed (Periodic Background Sync), tell other tabs about app updates (BroadcastChannel), ask for persistent storage again after Install, route a second OS launch into the running WebOS (`launch_handler`), `updateViaCache: "none"`, a manifest `id`; Static Routing after measuring; file handlers and share target later with their own ADRs. Seven open questions in the findings
- [ ] **Dev-only apps and a session bridge** (owner, 2026-10-26, [findings](brainstorm/2026-10-26_dev-apps.md)). Apps that exist only under `bun dev` (`src/lib/apps/dev/`, a serve-only Vite plugin; never in the build, catalogue, precache or changelog) that talk to the Claude Code session the owner works in: Vite's HMR websocket, a serve-only plugin, a local MCP channel server pushing into the session, typed tools back. First app: an icon workbench (previews at every size in both themes, candidates from the session, Accept and the session writes `icon.svelte`). Under `bun dev` reloads restore windows without asking and dev apps keep state in `storage.window()`. Eight open questions in the findings
- [x] **Achievements API** (owner, 2026-10-27, from the App Store redesign). Done as [ADR-078](adrs/078-achievements.md) ([brainstorm](brainstorm/2026-10-27_achievements.md)): AchievementsService, `define_app({ achievements })` with `goal` and `secret`, `get_app_context().achievements` (`achieve`, `progress`), `/var/lib/apps/{id}/achievements.json` merged on every change and kept by an uninstall with data, one toast per unlock, the catalogue count plus `store/achievements.json`, the time-used Goals as five built-in achievements, App Store section and card count, Game Hub Trophies tab, `achievements [app]`. First adopters: Minesweeper, Sudoku, Hop, Snake, 2048, Solitaire, Doodlehop
  - [x] Sweep, AI games and creative apps (2026-10-27, [brainstorm](brainstorm/2026-10-27_achievements.md#sweep-the-other-apps-decided-second-session)): Alibi and Unsaid (five each, one secret), Paint, Hopsprite, Tape Sketch (three), Font Maker, Warren, Brackets (four), at each app's own save, export or end-of-round event
  - [x] Sweep, arcade and colour games (2026-10-27): Blocks, Lunar Lander, Maze, Jigsaw, Tic-Tac-Toe, Color Recall, Crack the Code, Hex Guess, Odd One Out, Gradient Sort, Checkout Challenge
  - [x] Sweep, grid puzzles (2026-10-27): Sokoban, Nonogram, Kakuro, Futoshiki, Nurikabe, Hutches, Plots, Sun & Moon, Tunnels, Word Search: five or six each (first solve, daily, largest size or hardest level, 25 solves from the stats they keep, a secret), at each game's solve
  - [x] Sweep, routine and capture apps (2026-10-27): Pomodoro (reported from the shared timer, so a phase ending with no window counts), Tea Timer, Speed Reader, Kanban, Doc Scan, Motion Watch (from its background job), Recorder
- [x] **Release notifications.** Done as [ADR-026](adrs/026-release-notes-intro.md): typed changelog, "Updated" and "update available" toasts, Settings › What's new, full-screen first-boot introduction. Originally: after an update, users get a popup they can open to see what changed or was added. The same notes are viewable in Settings. Builds on ADR-004, which planned a hand-written `CHANGELOG.md` rendered in Settings (not built; the file doesn't exist yet) and an "update available" toast. Open questions:
  - What shows before vs after reloading into the new version?
  - How do we track which version a user has seen?
  - Is the changelog format structured or markdown?
  - Is it the ADR-006 notification or a dedicated window?

- [ ] **Organising apps** (owner, 2026-10-28; idea from LaxDOTexe: "can I catagorise the apps? there are so many i kinda want to put them in like a sub folder (for example, one to hide the ones i wont use) maybe just a \"my apps\" folder"). Today the start menu groups by the fixed manifest `category` only, uninstall is the only way to hide an app (it still shows in search under Not installed), desktop and mobile-home folders open File Explorer, and the mobile drawer is A to Z. Ideas floated, none picked: desktop folders open as an app-grid popover and a start menu Pinned section read from a directory of `.desktop` shortcuts; start-menu collections in their own JSON; favourites plus a hidden flag. Open: model, whether uninstall is enough as hiding, which surfaces (start menu, mobile home and drawer, desktop folders, App Library)
  - Favourites shipped as the first step ([ADR-083](adrs/083-favourite-apps.md)); collections, folders and hiding without uninstall are still open
- [-] **App information** (owner, 2026-10-28: a friend had no idea how to play Plots). A way to open, from inside any app, what the app is and how to use or play it. Today an app's `description`, `pitch` and `highlights` only show in the App Library and the Showcase, and Getting started covers the OS, not each app. Open: where it opens (window menu, title-bar button, Mod+? or a first-launch card), what it shows (the existing pitch and highlights, or a new per-app "how to play" field in the manifest), and whether games get rules written for every one of them
  - [x] Mechanism shipped ([ADR-085](adrs/085-app-guides.md)): a lazy `guide.md` per app, the window's ? button (nav bar on phones), F1 (`win guide`), `app guide <app>`, shown by itself on an app's first launch with no props; Plots has the first guide
  - [x] Writing pass (2026-10-28): a guide for every app; apps that explain themselves set `guide_on_launch: false` and only open it from ? or F1; the guide became a modal card (a bottom sheet on phones)

---

## Unscheduled Ideas

Owner ideas with no design yet. Each needs a brainstorm before anything is built. Source: [legacy gap analysis](brainstorm/2026-02-01_legacy-gap-analysis.md).

- [ ] App isolation via Shadow DOM
- [ ] Kernel custom events with zod-validated payloads
- [ ] Window events for file upload (and similar app-level events)
- [ ] **Temporary camera app** (owner, 2026-10-29). No design yet; what "temporary" covers (photos that expire, nothing saved, a stopgap until another app has it) is open
- [x] "App store": designed 2026-10-26 as [ADR-077](adrs/077-app-store.md) ([brainstorm](brainstorm/2026-10-26_app-store.md)). Installed = cached, catalogue and flat boot, app updates without reload; three stages.
  - [x] Stage 1 (2026-10-26, 3.74.0): installed means downloaded and kept offline, StoreService, Install and Open, App Library renamed App Store, system apps out of the precache
  - [x] Stage 2 (2026-10-26, 3.74.0): the build writes the catalogue, icon sprite and a chunk per manifest; boot reads only the installed apps' entries and loads their code after first paint; the full catalogue on demand (Store, search, Open with, links, intro, announcements, Game Hub); sprite icons for apps that aren't installed; versions per app; release notes on the update screen; a core hash that holds across app-only releases. Boot 218.7 → 164.2 KB gz
  - [x] Four core apps (2026-10-27, 3.74.0): only App Store, Settings, File Explorer and Terminal are installed by default and locked; the other system apps install like any app; Docs' pages load on read (Docs 851 → 59 KB gz to install)
  - [x] Stage 3 (2026-10-27, 3.74.0): an app-only deploy updates apps without a reload; open windows show Update (titlebar, taskbar, switcher card, App Store Updates) and Restart app reopens them on the new version; one asset cache pruned against installed apps; other tabs follow through a BroadcastChannel
  - [x] Release out of the bundle (2026-10-27): the running version comes from the catalogue and the changelog from `store/changelog.json`, so an app-only deploy leaves `sw.js`, the precache and the core hash unchanged and Settings shows the new release without a reload
  - [x] Store redesign (2026-10-27, 3.74.0, [brainstorm](brainstorm/2026-10-27_app-store-design.md)): Discover (featured carousel, shelves, categories), All apps and categories, Library (size, time used, Uninstall) and Updates (Update all) as places, an Install / Open / Update / progress button on every app, a store-like app page with goals; the OS counts each app's active time (`/var/lib/apps/usage.json`)
  - [x] Follow-ups (owner, 2026-10-27): `list` and `listings` take `{ all: true }` instead of "call `catalogue()` first"; `define_app`'s `version` deprecated and dropped from every app; the manifest import rule lifted
  - [x] Try examples (2026-11-06, 4.4.0, [brainstorm](brainstorm/2026-11-06_app-discoverability.md)): every app's `meta.ts` names one concrete thing to do with it (`example`), shown as "Try: …" on App Store cards and the app page, and matched by search
  - [x] App screenshots (2026-11-06, 4.4.0, [brainstorm](brainstorm/2026-11-06_app-discoverability.md)): a `preview.webp` for fifteen apps on their App Store page and announcement, taken by `scripts/previews/capture.mjs` with sample content
  - [x] Experimental apps (2026-11-07, 4.6.0, [ADR-097](adrs/097-experimental-apps.md), [brainstorm](brainstorm/2026-11-07_experimental-apps.md)): `experimental: true` in an app's `meta.ts` puts an "Experimental" badge on its App Store card, row and page, Discover, the start menu, the phone's app list, Game Hub, the new-app announcement and its window title bar; `app info` and `app list` show it. Harbour is the first
  - [ ] Rough edges: a page or app fetched with a `?retry=` query misses the cache offline in a later session; a fork build shows empty categories with a 0 count; a dirty window answered "Don't save" comes back without those changes when Restart app is cancelled

---

## Completed

- [x] Kernel + service registry
- [x] WindowsService (lifecycle, geometry, z-ordering, snapping)
- [x] AppsService (registry, launching, define_app)
- [x] SettingsService (theme, taskbar position, localStorage, now `/etc/settings.json`)
- [x] DesktopService (grid layout)
- [x] FilesService (basic OPFS read/list/upload/delete)
- [x] VersionService (ADR-004, polling + visibilitychange)
- [x] Window system (drag, resize, snap, minimize, maximize)
- [x] Desktop + taskbar + start menu
- [x] File Explorer (basic browsing, navigation, search)
- [x] System apps: Settings, File Explorer, Kernel
- [x] App auto-discovery via glob
- [x] ADR-006: Notifications Service design
- [x] ADR-007: Shell Service & Terminal design
- [x] ADR-008: App Props Validation with Zod design
- [x] ADR-009: App Ecosystem catalogue
- [x] ADR-010: URL Deep Linking design
- [x] ADR-011: Desktop Enhancements design
- [x] ADR-012: Shortcuts Service design
- [x] ADR-013: Tasks Service design
- [x] ADR-014: Window Enhancements design
- [x] ADR-015: Customization & Theming design
- [x] Code style decision: keeping snake_case ([brainstorm](brainstorm/2026-01-26_code-style-conventions.md))
- [x] Version update system design ([brainstorm](brainstorm/2026-01-27_version-update-system.md))
- [x] Legacy gap analysis ([brainstorm](brainstorm/2026-02-01_legacy-gap-analysis.md))
- [x] ADR-016: Mobile Support design
- [x] ADR-017: Keyboard Shortcuts Strategy design
- [x] Agent guidelines: PRINCIPLES.md, CONVENTIONS.md, CLAUDE.md rewrite ([brainstorm](brainstorm/2026-10-10_agent-guidelines.md))
