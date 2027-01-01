# Mobile home: pages and search
**Date:** 2027-01-01
**Participants:** owner, Claude

## Context
Owner: "we need to rework mobile home. I would basically want instant access to quick search of apps and options to add the ones i pick to home screen/screens maybe more like normal iphone/android".

Today the home is the Niagara-style list from [2026-10-25](2026-10-25_niagara-home.md): clock, four recent apps, one vertical list of pins and widgets, a letter rail on the right edge (`src/lib/core/components/mobile/mobile-home.svelte`, `letter-index.svelte`). Search exists only inside the full app list, and apps are pinned one at a time through a menu. The icon pages and dock from [2026-10-19](2026-10-19_mobile-home-widgets.md) were deleted with that change.

## Decisions
- **Pages like an iPhone.** Swipe sideways between screens of icons, four per row on a phone, widgets among them. The user decides which screen an entry is on; entries close up with no gaps. Rejected: free cells (a rotated phone or a tablet changes the grid and icons land in odd places), one scrolling grid (no screens).
- **Search bar at the bottom of every home screen.** One tap opens the keyboard, results show while typing, Enter opens the best match. Rejected: swipe down (invisible, clashes with pull-to-refresh), both.
- **Adding apps.** "Add apps" in edit mode: the app list with checkboxes and search, Done puts the ticked ones on the current screen. Holding an app in the search results or the full list offers "Add to home screen". Not picked: dragging out of the app list.
- **Clean home.** Only icons, widgets, page dots and the search bar. Recent apps show when search opens, all apps A to Z below them, and the letter rail moves there. The clock is a widget, not part of the home.
- **No dock** (owner, against the recommendation).
- **Folders later.** Existing folders stay on home and open File Explorer, like today.
- **Existing pins are kept**, in today's order.
- **Shell:** nothing new. `ui launcher` opens the new search on the phone.

Model, migration and service changes: [ADR-106](../adrs/106-mobile-home-pages.md).

## Key takeaways
- Finding an app and keeping an app are the two jobs of a phone home; both were two or more steps away.

## Action items
- [x] Build (one agent, one release): 4.31.0, build notes in the ADR
- [ ] Check hold-then-drag and page turning on the owner's phone (Samsung Internet)

## Next session topics
- App folders on the home screen, swipe down for search, dragging out of the app list.
