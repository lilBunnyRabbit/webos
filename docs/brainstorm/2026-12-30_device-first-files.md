# Device-first files
**Date:** 2026-12-30
**Participants:** owner, lead

## Context
Owner: "i wanted to convert an image from jpg to png and then i had to save it to file system, open the file system app, find it, find the download to device button, ... No. I want all tools to have direct download options. It doesnt serve as a tool anymore its just a pain. same goes for uploading files, i get the file system popup first then small button to open from device".

Earlier sessions: [open from device](2026-10-13_open-from-device.md), [app wave 7](2026-10-17_app-wave-7.md) (the buttons were removed), [save to device](2026-11-06_save-to-device.md).

## Topics discussed
### Opening (decided)
A split button: click opens the device's file chooser, the arrow has WebOS files and Paste. Rejected: two buttons side by side (no room on a phone), a source sheet on every Open (an extra click each time).

### Saving (decided)
A split button: click downloads at once with no dialog, the arrow saves to WebOS files. Several results come as one zip. Rejected: the native Save dialog each time, two visible buttons.

### Scope (decided)
Tools and viewers are device first. Document apps keep Save on the WebOS document and gain a direct Download and From device. Rejected: device first everywhere (re-saving a document would pile up copies in Downloads), tools only.

### Shell (decided)
`download <path>…` and `upload [folder]`.

### Results lost in /tmp (bug)
A file picked with "This device…" lives in `/tmp/device`, and tools that save next to the original wrote there. Fixed as part of this work.

### Later decisions
- `/tmp` is emptied only when no other tab is open. Rejected: deleting files older than a day, leaving it.
- Jigsaw keeps one copy of a device picture in its own folder. Rejected: a copy in Pictures, losing the puzzle.

## Key takeaways
- [ADR-104](../adrs/104-device-first-files.md) reverses ADR-044's "WebOS files first".
- No change to `pick_file` or `WindowHandle`: two shared components on top of what exists.

## Action items
- [x] `OpenButton`, `DownloadButton`, download helper, shell commands, Image Tools as the first app
- [x] The system viewers, Settings, Archive, Hex Viewer, Dev Tools, Diff, Link Preview, Speed Reader, Ask, Music Visualizer, Recorder, Soundboard, Jigsaw, Doodlehop, Cards, Web App, Glimpse, Shopping List, P2P Transfer, Motion Watch
- [x] The other tools: PDF Tools, Format Lab, Metadata, Icon Pack, SVG Workbench, the QR apps, Video Tools, Birdseye, GIF Player, Doc Scan, Markdown to PDF, Font Viewer
- [x] Document apps: Download and From device

## Next session topics
- "Add a folder" in Squash and Atlas still starts in WebOS files; a folder straight from the device is open.
