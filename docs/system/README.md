# System reference

How WebOS works **today**, in depth. ADRs say why a decision was made, brainstorm logs record how it was reached, and the roadmap tracks what's left. This reference describes what the code does right now. How things should *look* (tokens to use, the UI kit, app patterns, shell visuals) is in [docs/design](../design/README.md); keep the two in sync.

It covers all OS infrastructure: kernel, services, shell UI, the app model, persistence, theming and system apps. Non-OS user apps (`src/lib/apps/user/`) are left out; the ones with non-obvious internals (models, algorithms, protocols, formats) have their own pages in [docs/apps](../apps/README.md).

## Keeping it current

The reference is part of the code. A change isn't finished until the page that describes it matches.

- Changing a service, the shell, the app model, persistence, theming or a system app means updating its page in the same commit.
- A new service, shell component or system app gets a page, or a section in `system-apps.md`, and an entry in the index below.
- Record any gap between code and ADR under **Divergence from ADR** on the page, and add a dated revision note to the ADR.
- Behaviour that is a known bug or missing piece goes under **Known gaps**, not hidden.

## Index

### Foundations

| Page | Covers |
|------|--------|
| [overview.md](overview.md) | Layers, boot sequence, shell mount tree, source map, build & deploy, upgrading from v0 |
| [kernel.md](kernel.md) | Service registry, dependency order, lifecycle, boot progress |
| [persistence.md](persistence.md) | Everything stored: OPFS (user files, `/etc`, `/var/lib`), localStorage keys, versions, what survives reload (including session restore) |
| [theming.md](theming.md) | How theming works: tokens and the surface ladder, `color-scheme`, `cn`/`tv`, themes, fonts |
| [compat.md](compat.md) | Browser support check: the list of non-baseline web features, the `boot.ts` gate, the warning screen, dismissal, solo scope, Settings › About and `compat` (ADR-067) |

### Services

| Page | Key |
|------|-----|
| [services/settings.md](services/settings.md) | `settings` |
| [services/windows.md](services/windows.md) | `windows` |
| [services/files.md](services/files.md) | `files` |
| [services/version.md](services/version.md) | `version` |
| [services/notifications.md](services/notifications.md) | `notifications` |
| [services/dialogs.md](services/dialogs.md) | `dialogs` |
| [services/apps.md](services/apps.md) | `apps` |
| [services/desktop.md](services/desktop.md) | `desktop` |
| [services/session.md](services/session.md) | `session` |
| [services/clipboard.md](services/clipboard.md) | `clipboard` |
| [services/ui.md](services/ui.md) | `ui` |
| [services/shell.md](services/shell.md) | `shell` |
| [services/shortcuts.md](services/shortcuts.md) | `shortcuts` |
| [services/router.md](services/router.md) | `router` |
| [services/backup.md](services/backup.md) | `backup` |
| [services/tasks.md](services/tasks.md) | `tasks` |
| [services/extract.md](services/extract.md) | `extract` (desktop only) |
| [services/ai.md](services/ai.md) | `ai` |
| [services/speech.md](services/speech.md) | `speech` |
| [services/achievements.md](services/achievements.md) | `achievements` |
| [services/scheduler.md](services/scheduler.md) | `scheduler` |
| [services/background.md](services/background.md) | `background` |
| [services/store.md](services/store.md) | `store` |

### Shell

| Page | Covers |
|------|--------|
| [shell/window.md](shell/window.md) | Window frame, titlebar, drag/resize, app content |
| [shell/window-manager.md](shell/window-manager.md) | Renders all windows |
| [shell/desktop.md](shell/desktop.md) | Desktop surface and icons |
| [shell/taskbar.md](shell/taskbar.md) | Taskbar dock, items, tray + notification center, start menu |
| [shell/mobile.md](shell/mobile.md) | Phone and tablet shell: home screens, app search with the letter rail, switcher, nav bar |
| [shell/solo.md](shell/solo.md) | Solo shell: one app full page from a `#/solo/` link, Open WebOS bar |

### Core and app kit utils

Most utils are listed in the [overview's source map](overview.md#source-map); the ones with real behaviour of their own get a page.

| Page | Covers |
|------|--------|
| [utils/exif.md](utils/exif.md) | `kit/utils/exif` (app kit, ADR-048): EXIF, XMP and PNG text from JPEG, PNG and WebP bytes; `orientation()` |

### Apps

| Page | Covers |
|------|--------|
| [app-api.md](app-api.md) | The stable app API frozen at 1.0: what an app may rely on, what is internal, the semver rule |
| [apps/manifest.md](apps/manifest.md) | Every `define_app` field |
| [apps/lifecycle.md](apps/lifecycle.md) | Discovery, launch, props, close |
| [apps/app-context.md](apps/app-context.md) | `get_app_context()`: window and storage handles |
| [apps/file-associations.md](apps/file-associations.md) | How `open(path)` picks an app |
| [apps/writing-an-app.md](apps/writing-an-app.md) | Building a new app, step by step |
| [system-apps.md](system-apps.md) | File Explorer, Settings, Kernel, Text Editor, Media Preview, PDF Viewer, HTML Preview, CSV Viewer, Activity Monitor, Style Guide, Calculator, App Store, Terminal, Docs, Getting started |

## Page shape

Service pages follow one template, so the same thing is always in the same place:

```
# {Name}Service
Key `x` · Depends on: … · ADR: … · Source: `path/`
## Purpose
## Public API
## State
## Lifecycle
## Persistence
## Behaviour & invariants
## Divergence from ADR   (only when there is one)
## Known gaps
```

Shell and app pages cover: responsibilities, the services they read, interactions (mouse and keyboard), the platform APIs they use, and known gaps.
