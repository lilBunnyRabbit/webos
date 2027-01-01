# ADR-106: Mobile home in pages
**Date:** 2027-01-01
**Status:** Implemented 2027-01-01

> **Revision 2027-01-01: build notes.**
> - In edit mode Add apps, Add widget and Done take the search bar's place. On top they'd cost a row of icons on a small phone or push the icons down under the held finger.
> - The app search puts its field on top, so results stay clear of the keyboard on iPhone too, where it overlays the page. The home's bar stays at the bottom. The bar has an App Store button, so the store stays one tap away.
> - The letter rail scrolls the list it sits beside instead of swapping in one letter's apps; sliding left onto an app of the held letter still launches it.
> - Resizing a widget writes only its `.widget` file, not the screens: what it pushed on comes back when it shrinks.
> - A screen that only got shorter while a text field has the focus (the phone's keyboard) isn't repacked.
> - `DesktopFolder.write_shortcut` lists the new entry at once, as `write_widget` did, so it can be placed on a screen right after pinning.

## Context
The phone home goes from one vertical list back to screens of icons, with search one tap away ([brainstorm](../brainstorm/2027-01-01_mobile-home.md)). Extends [ADR-016](016-mobile-support.md) and [ADR-022](022-desktop-folder.md): `/home/Desktop` stays the one source of entries, and the phone keeps only their arrangement.

The earlier grid stored a single order and cut pages by capacity, so moving one icon shifted every later screen and nobody could decide what was on screen two.

## Decision
**File.** `/var/lib/desktop/home-layout.json` version 2: `{ version: 2, pages: string[][] }`, entry names per screen in order. Version 1 (`order`, with or without `dock`) migrates on load to a single page holding that order, and is written back once.

**Placing.** Inside a screen, entries flow left to right, and a widget takes `min(w, columns) × h` cells with icons around it, as in `paginate_spans` before 2026-10-25. Columns and rows are measured: four columns on a phone, more on a tablet.

**Overflow.** What doesn't fit a screen moves to the front of the next one, or to a new screen at the end. Showing a layout on a smaller screen or rotating never writes the file. Only a change by the user saves, and it saves the screens as shown.

**Unknown and gone entries.** An entry no page knows (pinned from an app or the desktop) goes to the end of the last screen. Gone names are skipped and dropped at the next save. Empty screens disappear on save; edit mode shows one empty screen at the end to drag onto.

**Service.** `MobileDesktopService` replaces `home()` and `move_item()` with pages: reading the stored pages as entries, and saving an arrangement. The packing is pure code in `home-layout.ts`; the component measures.

**Search.** The full app list stays `UiOverlay.LAUNCHER` (ADR-028), so Back and Home close it. No new overlay, service or state layer.

## Alternatives Considered
- **One order cut by capacity** (the earlier grid): a screen's contents depend on everything before it.
- **Cells per entry** (`page, x, y`): allows gaps, but every other screen size needs a second arrangement.
- **A dock:** the owner doesn't want one.

## Consequences
- The list home and its clock and recent rows are removed.
- Going back to an older WebOS version reads a version 2 file as no saved order: entries show in folder order.
- Widgets show their width again, which the list ignored.
