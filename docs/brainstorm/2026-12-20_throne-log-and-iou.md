# Throne Log and IOU
**Date:** 2026-12-20
**Participants:** owner, Claude

## Context
Owner: "poop tracker: track duration, count, etc and provide dashboard - tracking for multiple "profiles"" and "loan tracker: simply if i get money from someone for something, or i lend it, etc to have an overview of what i gave and what i got from a person".

Both are forms over one JSON file, like Work Hours (`src/lib/apps/user/work-hours/`, `storage.file()` at `work-hours.app.svelte:51`) and Time Since (`src/lib/apps/user/time-since/`). No new format, algorithm or dependency, so no ADR and no `docs/apps/` page.

## Decisions

### Throne Log (`throne-log`)
- **Logging:** live timer per profile (Start, Stop saves the visit) plus "Add past visit" with time and duration by hand. Every visit can be edited or deleted. A running timer is saved in the data file, so it survives a reload and shows in every window. Rejected: manual only (duration is a guess), one-tap count (no duration).
- **Fields per visit:** start time, duration, then all optional: Bristol type 1–7, note, rating 1–5, location tag (home, work, elsewhere). Optional fields never block saving; Stop saves at once and the details can be filled in after.
- **Profiles:** people or pets, each with a name, emoji and colour. Add, rename, recolour, delete (with confirm).
- **Dashboard:** per profile: count today, week and month, average duration, visits per day chart, time-of-day spread, Bristol distribution, streak, last visit. An "All" view overlays the profiles on one chart to compare them. Charts are hand-drawn SVG with no dependency.
- **Shell:** no commands (owner's call).
- **Widget:** Start/Stop for the current profile and today's count.
- **Data:** `storage.file()` in `/var/lib/apps/throne-log/`, a versioned JSON (`version`, `profiles`, `visits`, `running`).

### IOU (`iou`)
- **Model:** person ledger. Each person has entries: date, amount, direction (I gave or I got), what it was for, note. A person's balance is the running sum ("Ana owes you 35 €"). A repayment is an entry in the other direction. "Settle up" adds the balancing entry. Rejected: loans with repayments (more taps per entry), ledger with an optional link (complexity with no clear need yet).
- **Overview:** people sorted by balance, totals for owed to you and you owe.
- **Currency:** a default currency set in the app (EUR at first), plus an optional currency per entry. Balances are kept per currency and never converted (no live rates, no network).
- **Shell:** no commands (owner's call).
- **Widget:** totals for owed to you and you owe, plus the top balances.
- **Data:** `storage.file()` in `/var/lib/apps/iou/`, a versioned JSON (`version`, `currency`, `people`, `entries`).
- **Built (2026-12-20):** `ledger.json`. Every entry stores its own currency (the form starts with the usual one), so changing the usual currency later never relabels old entries. Amounts are kept in the currency's major unit and summed in minor units (cents), so balances add up exactly. Settle up confirms first and adds one entry per currency that isn't square, dated today, "Settled up". The overview groups people into owe you, you owe and square, each ordered by its first balance: the usual currency first, then by currency code, then biggest first. Typed amounts are never rounded: a lone separator before exactly three digits groups thousands when the currency has fewer than three decimals (`1,000` yen, `1.234` euros), and more decimals than the currency has is an error on the field. The widget lists the biggest balances first, whichever way they point. Add to desktop toggle in the toolbar, like Work Hours.

### IOU: let off part of a loan (decided, after 4.21.0)
Owner: "ok i will cover that part of that loan and you don't have to fully give back", same for a loan to me.
- **Model:** `direction` gains `forgave` (I let them off) and `forgiven` (they let me off). It counts toward zero like a repayment, but no money moves. Old files stay valid: the schema accepts two more values and the file stays `version: 1`. Rejected: a flag on a repayment ("I got 30 €" would be false), a covered amount stored on the loan (that's the loans-as-items model, rejected in round 1).
- **Where:** directly from the loan item. Every `gave` / `got` row gets "Let off part…", which asks for an amount (pre-filled with the rest of the row's amount) and an optional note. A `gave` row makes a `forgave` entry, a `got` row a `forgiven` one, in the loan's currency.
- **Link:** the let-off entry stores `covers: <entry id>`. The loan row shows "Lent 100 € · 30 € let off". The let-offs on one loan can't add up to more than its amount. Deleting a loan deletes its let-offs too, after a confirm.
- **Display:** let-off rows are muted ("Let off 30 €"). The person view shows "You let off X" and "They let you off Y", one per currency. The overview totals stay owed to you / you owe.

### Both
- Desktop and mobile, container queries, UI kit only.
- Owner's own request: no extra credit.

## Key takeaways
- Two small productivity apps on the existing tracker pattern; no OS change.

## Action items
- [x] Build Throne Log (2026-12-20)
- [x] Build IOU let off part of a loan (2026-12-20)
- Build Throne Log and IOU in parallel (independent files; only `changelog.ts` and `package.json` overlap, resolved at merge).
- Ship both in one minor release.

## Revision 2026-12-20: Throne Log as built
Calls the build made inside the decisions above:
- **Widget profile.** "Add to desktop" (the profile's ⋯ menu, desktop only) pins a widget with `{ profile: id }`, like Time Since's counters. A widget added from the App Library or the phone home has no prop and follows the first profile. The app takes the same `profile` prop, so a widget click opens that profile. A visit for a profile deleted meanwhile (another window) isn't saved; the app says so.
- **File.** `/var/lib/apps/throne-log/throne-log.json`, `{ version: 1, profiles, visits, running }`. `running` is a list of `{ profile, start }`, one per profile, so several timers run at once. Times are epoch ms; `bristol`, `rating`, `location` are `null` when unset, `note` is `""`. Visits are kept sorted by start.
- **Colours.** Seven theme tokens to pick from: primary, secondary, tertiary, accent, info, success, warning (no error: it reads as a fault). A new profile starts on the first one nobody uses.
- **Stop.** In a profile, Stop saves and opens the details form with Skip; in All, Stop saves and toasts. A Cancel timer action discards a running visit, asking first after a minute. A timer that ran over four hours is never saved by Stop: the form opens on its start time, says how long the timer ran and asks for the real duration; Save stores the visit and ends the timer, Cancel leaves it running. The widget's Stop on such a timer opens the app on that form (`{ profile, finish: true }`), the All view switches to the profile and opens it.
- **All view.** Visits per day is a 7-day average per profile: raw daily counts overlaid as lines were unreadable. Time of day stays raw counts. A table lists today, week, month, average and streak side by side.
- **Limits.** A visit can't start in the future or last over four hours.

## Revision 2026-12-20: IOU let off as built
Calls the build made inside the let-off decisions:
- **Row action.** A hand button on `gave` / `got` rows, beside Edit and Delete (no hover, so it works by touch). It opens an inline form under the row (amount and a note); the let-off is dated today.
- **Cap (after review).** A let-off is at most the smaller of the loan less its other let-offs and what the person still owes that way in that currency, so a let-off never flips a balance. The pre-fill is that number, and the button is hidden when it's 0 (a repaid loan, a repayment row, a "Settled up" row). Editing a let-off uses the same cap, leaving itself out.
- **Row text.** The loan's subtitle reads "1 Dec 2026 · 30,00 € let off"; the amount column still shows the loan's full amount. A let-off row is muted, titled "You let off 30 €" or "Ana let you off 30 €", with "on Concert tickets" (or "on lent 100 € on 1 Dec") in its subtitle. Its sign follows the balance (a let-off on money you gave shows −). In a narrow window the subtitle wraps (date, let-off part, note each on their own line when they don't fit) so the let-off part always reads in full; from `@md` up it stays on one line.
- **Edit.** Editing a let-off reopens the same small form, capped at the loan less its other let-offs. Editing a loan can't bring its amount below what's let off on it, counted in the form's currency with each let-off rounded on its own (two 10,50 € let-offs are ¥22, not ¥21), the way balances add them; a changed currency or direction carries over to its let-offs.
- **Person view.** "You let off X" and "Ana let you off Y" under the balance, one line per currency, using the person's name rather than "They".
- **Model.** `covers` is optional on every entry in the schema; `let_off()` refuses an amount over what's left or an entry that isn't a loan. A let-off whose loan is gone (deleted from another window meanwhile) stays as a plain repayment-like entry.

## Next session topics
- Throne Log: export or share with a doctor? Reminders through the scheduler?
- IOU: lent objects with no amount, linking a repayment to a loan, shell commands if wanted.
