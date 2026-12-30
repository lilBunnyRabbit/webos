# ADR-104: Device-first files
**Date:** 2026-12-30
**Status:** Implemented

> **Revision 2026-12-30: part 1 as built** (the two buttons, the helpers, the shell commands, Image Tools). Both buttons are in `$lib/core/components/device`, not the UI kit: the kit's barrel is part of the boot chunk, and there they took it over the 180 KB budget. `DownloadButton` takes two saves, since apps have two kinds: `onsave` writes without asking ("Save to WebOS files") and `onsave_as` opens the save picker ("Save to WebOS files…", or "Save as…" beside the first). Its `results` run on click, so a tool can make the file only when it's asked for. Point 4 is `results_folder(source, fallback)` (`$lib/core/utils/results-folder`). The save and folder pickers had the same trouble: an app that starts them next to a device file landed in read-only `/tmp/device`, so any `start_path` under `/tmp` now opens `/home`. Folder pickers ("Add a folder…" in Squash and Atlas) still start in WebOS files.

> **Revision 2026-12-30: when `/tmp` is emptied.** Every starting tab used to empty `/tmp`, which deleted device files still open in another tab (Doc Scan and Video Tools then failed to download). Owner's decision: a tab empties `/tmp` only when no other tab is open. Each tab holds the Web Lock `webos.files.tmp` shared, and a starting tab clears the folder only if it gets the lock exclusively. With a tab always open, temporary files stay until all tabs close. Rejected: deleting files older than a day (a tab left open overnight still loses its files). The session no longer restores windows on `/tmp/to-device/…`: the link to the device file is in memory only, so a save there would go nowhere.

> **Revision 2026-12-30: part 3 as built** (document apps).
> - Apps with toolbar icons (Text Editor, Paint, Image Editor, Forms, Funky DSL, API Client, Algorithms, Nonogram, Recipe Box, Brackets, Color Tools) have `OpenButton` in place of Open… and a `DownloadButton` after Save as…, without an arrow since Save is right beside it. Mod+O still opens the WebOS picker where there was one: not in API Client, Algorithms, Recipe Box, Brackets or Color Tools.
> - Apps with a File menu (Warren, Wireframe, Tape Sketch, Hopsprite, Font Maker, Proposals) have "Open from this device…", "Open from WebOS files…" and "Download {document}" in it. Exports there download, and a "Save … to WebOS files" submenu stands in for the arrow.
> - A device file in `/tmp`: most apps keep its path and their Save already treats `/tmp` as read-only, so it goes to Save as. Text Editor, Funky DSL and Forms open it as an unsaved document under its own name, because they lock the editor for system files or remember the file's folder. Apps that save as you go copy it first: Brackets and Color Tools palettes into Documents, Forms answers into the folder last used for a form. Recipe Box copies it into its recipes folder.
> - API Client's Download beside Send collects the response in blobs, not in `/tmp`: it can be private, and a page isn't told when the browser has read a file it should then delete.
> - The long File menus overflowed short phones, so the mobile menu sheet now has a height limit and scrolls.
> - Moonrabbit's Markdown export downloads first. Its photo picker still reads device files in memory: `OpenButton` would leave an unencrypted copy in `/tmp`. Kanban has no file to export or import, so it didn't change.

> **Revision 2026-12-30: part 2B as built** (the system viewers, Settings and 17 user apps). Archive, Hex Viewer, Dev Tools › Hashes and P2P Transfer pass `OpenButton` an `onfiles(files)`, so a device file is read where it is and never copied into `/tmp`. Viewers have Download without an arrow: they make nothing that could be saved in WebOS. A device file has no lasting path, so what an app keeps by path changes. Jigsaw keeps one copy of the picture in its data folder (`/var/lib/apps/jigsaw/picture/`), replaced when another puzzle starts, so the puzzle survives a reload (owner); a Soundboard pad's picture is copied beside its sounds on Save; Diff opens it as editable text whose first save asks where; Speed Reader doesn't remember the place in one. In Recorder a downloaded take counts as kept: closing the window no longer warns about it.

## Context
Converting one JPG to PNG meant saving into WebOS, opening File Explorer, finding the file and choosing Save to disk. Opening had the same detour: the WebOS picker first, then a small "This device…" button in its footer ([brainstorm](../brainstorm/2026-12-30_device-first-files.md)).

- ADR-044 removed the per-app "From device…" buttons, so about 80 Open buttons lead to the WebOS picker.
- ADR-095 put the device in the save picker only. Tools that never show that picker (Image Tools › Convert, Squash and Fit, Video Tools, Birdseye, Metadata) write straight into WebOS files.
- "This device…" copies the file into `/tmp/device`, and those tools save next to the original. Their result lands in `/tmp/device` too, which is emptied at the next boot.

## Decision
1. **`OpenButton`**, a split button in core components. The main part opens the browser's file chooser at once. The arrow opens a menu with "From WebOS files…" and "Paste…". It resolves paths through the existing `import_device_files`, `pick_file` and `pasted_paths`, so an app keeps the one loader it has. `pick_file` and `WindowHandle` don't change.
2. **`DownloadButton`**, its pair. The main part puts the result in the browser's downloads with no dialog. The arrow opens a menu with "Save to WebOS files…", which runs the app's existing save. Several results download as one zip.
3. **Scope.** Tools and viewers use both. Document apps (Text Editor, Warren, Wireframe, Paint and the like) keep Save on the WebOS document and gain a direct Download and a direct "From device".
4. **No results in `/tmp`.** A tool that saves next to its source uses its fallback folder (Pictures, Videos, Documents) when the source is under `/tmp`.
5. **Shell.** FilesService contributes `download <path>…` (takes piped `file` values; several files or a folder become one zip) and `upload [folder]` (the device's chooser, copies into the folder, yields the new `file`s; default is the current folder).

This reverses "one Open button per app, WebOS files first" from ADR-044. Its mounts and picker sources stay, and so does ADR-095's "This device…" in Save as.

## Alternatives Considered
- **Two plain buttons side by side.** Nothing hidden, but toolbars are tight at phone width.
- **A source sheet inside `pick_file`.** No app changes, but every open costs an extra click.
- **The native Save dialog on Download.** Chooses the folder each time, one more step than asked for. It stays available under Save as › This device….
- **`from: "device"` on `pick_file`.** Changes the public window API for something a component can do with what exists.

## Consequences
- Opening a file that is already in WebOS takes one more click. Drop, paste, "Open with" and file associations are unchanged.
- A device file is still copied into `/tmp/device`. Apps that hold big files in memory (Archive, Hex Viewer, P2P Transfer, Dev Tools › Hash) keep doing that.
- Browsers may ask once before a page downloads several files in a row; one zip avoids it.
- New tools use `OpenButton` and `DownloadButton` instead of drawing their own.
