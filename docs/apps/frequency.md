# Frequency
Id `frequency` · Source: `src/lib/apps/user/frequency/` · [ADR-105](../adrs/105-frequency-patterns.md) · [brainstorm](../brainstorm/2027-01-01_frequency.md)

## What it does

Counts how often things happen and finds what goes together. You make a list of things (meals, coffee, headaches) and tap one each time it happens. Each thing has its history, counts per day, times of day and an average; Patterns says in words which things are linked on the same day, the day after or within hours.

## How it works

| File | Holds |
|------|-------|
| `log.ts` | The file's schema and every change to it, counts and averages (`log.test.ts`) |
| `patterns.ts` | The pattern search, `find_patterns` (`patterns.test.ts`) |
| `patterns.worker.ts`, `find.ts` | The search in one worker shared by every window, ended after 30 s without a question |
| `sentences.ts` | A pattern as a sentence and the two numbers behind it |
| `frequency.app.svelte` | The window: Log and Patterns, the open thing, forms, the undo bar |
| `home-view.svelte`, `thing-view.svelte`, `patterns-view.svelte` | The three pages |
| `thing-editor.svelte`, `entry-editor.svelte` | The two forms |

The clock and date helpers and the colour list come from Throne Log (`../throne-log/log`), the emoji and colour picker from `$kit/components/badge-picker`, the charts from `$kit/components/chart`.

### Logging

A tap saves an entry at the current time. For 10 seconds a bar at the bottom offers Undo and, after a log, Note; a deleted entry gets the same bar instead of a question beforehand. Deleting a thing deletes its entries and asks first.

`save_entry` (`log.ts:75`) adds an entry or replaces the one with its id, so a new log, an edit and an undone delete are one path. If the thing is gone (deleted in another window while a form was open), it returns the file unchanged and the app says so. If only the entry is gone, saving the form puts it back.

### Tracked days

A tracked day is a local calendar day with an entry of any thing. A thing counts from `first_day` (`log.ts:112`): the day it was made, or of its first entry if that's earlier. Before that it's unknown, and on tracked days after it a thing with no entry counts 0. The average is over those days without today, which isn't over. Untracked days are left out.

### Patterns

`find_patterns` (`patterns.ts`) reads the entries into counts and clock times per tracked day, plans every test that has enough data, runs them and keeps what passes.

| Kind | Tests | Strength | Enough data |
|------|-------|----------|-------------|
| Same day | One per pair | The difference between B's average on A's high days and on the other days | 14 shared tracked days that had something else than B logged, 5 in each group |
| Next day | Both directions, and each thing with itself | The same, with B from the day after. Only pairs of days next to each other in the calendar, both tracked | 14 such pairs, 5 in each group |
| Within hours | Both directions | B's entries with an A 0–1, 1–2, 2–4 or 4–8 h before, above what shuffles give on average; the band where that's largest | 14 shared tracked days, 10 B entries, any A entry |

- **High days.** Days with A above its median. When fewer than 5 days are, the days at the median or above instead: a habit of most days that never happens twice then splits into days with it and days without. It looks at A alone, never at the link, so it can't favour a result. The sentence names the count ("on days with Coffee 3 or more times").
- **Who splits a same-day pair.** The pair has no direction, so A is the thing whose median splits the days more evenly. That looks at each thing alone, never at the link, so it can't favour a result.
- **Days with only B.** They're left out of the same-day test. Such a day is tracked because of B alone, so with few things every day without A would be a day with B, and unrelated things would look like they drive each other away (up to 98% of random logs showed a false link before). Two things that each happen at most once a day, with nothing else tracked, therefore have no same-day test.
- **Nothing to find.** A day test whose B never changes is not run: it couldn't find anything and would only make the others harder to pass.
- **Chance.** Day tests deal B's counts out to the days again at random and are two-sided (`day_chance`). The hours test keeps B where it is and lets whole days of A trade places with their clock times kept (`hours_chance`), yesterday's late entries included when yesterday was tracked. A fixed routine has the same hits in every shuffle, so it's never a link.
- **Four bands, one test.** Every shuffle also gets its best band. The average hits per band are worked out exactly (`band_odds`) instead of from the shuffles, so a test can stop early.
- **Stopping early.** A test ends once 20 shuffles were at least as strong as the data (Besag and Clifford's sequential p-value, valid wherever it stops). Most unlinked pairs end within a few hundred shuffles; only the promising ones run to the end: 50 shuffles per planned test, at least 1,999. That many lets one clear link pass alone however many things there are.
- **Many pairs.** Benjamini–Hochberg at 10% over all tests that ran.
- **Same log, same answer.** Each test's shuffles are seeded from its kind and the two ids.

Clock times are minutes of the local day. An A in the same minute as B counts as before it, in both directions.

**Measured.** False alarms: 200 random logs without any link for each of ten kinds (2 to 4 things, 30 to 120 days, daily and rare): a pattern showed in 0–10% of them, against the 10% aimed for. A log with five things and one of them daily (400 logs, 75 days): 4%.

| Log | Tests | Time |
|-----|-------|------|
| 365 days, 10 things, 7,160 entries, no links | 235 | 0.64 s (Node, desktop) |
| 365 days, 10 things, 14,471 entries, no links | 235 | 1.0 s (Node, desktop) |
| 1,095 days, 10 things, 32,317 entries, no links | 235 | 4.3 s (Node, desktop) |
| 365 days, 10 things that all move together, 5,330 entries | 235 | 9.7 s (Node, desktop) |
| 365 days, 10 things, 5,021 entries, a few links, from the tap on Patterns to the result | 235 | 0.8 s (Chromium, longest frame 31 ms) |

### Compare two

Two things' counts on the tracked days of the last 30, on one `LineChart` that breaks where days are missing. Two things with the same colour get two colours here. Under it, the pair's patterns, or why there are none yet.

## Data

`/var/lib/apps/frequency/frequency.json` (`storage.file()`, shared by every window):

```json
{
  "version": 1,
  "things": [{ "id": "…", "name": "Coffee", "emoji": "☕", "color": "warning", "created": 1798800000000 }],
  "entries": [{ "id": "…", "thing": "…", "at": 1798803600000, "note": "" }]
}
```

Times are epoch ms, entries sorted by `at`, `note` is `""` when unset and never used in patterns. `color` is one of Throne Log's seven theme colours. The window keeps the open view, thing and compared pair in its own state. No props, shell commands or widget.

## Dependencies & licences

None of its own.

## Limits

- A thing with the same count on nearly every day can't split days, so its day links aren't tested, except same-day ones the other thing can split.
- Two things that both slowly rise over months can show as linked: shuffling days doesn't remove a trend.
- A thing forgotten on a day when something else was logged counts as 0.
- Clock times are read in the browser's current time zone, so entries made in another one move.
- Every log saves the whole file. With 5,021 entries a tap takes about 60 ms in Chromium on a desktop, and 0.5–0.6 s with the CPU slowed 4×. Real phones are unmeasured.

## Decisions

- [Brainstorm 2027-01-01](../brainstorm/2027-01-01_frequency.md): a tap is a time with an optional note, empty days are left out, no widget, commands or reminder.
- [ADR-105](../adrs/105-frequency-patterns.md): the tests and why not correlation coefficients or fixed cut-offs.
