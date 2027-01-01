# ADR-105: Frequency and its patterns
**Date:** 2027-01-01
**Status:** Implemented

## Context
Frequency logs when things happen and looks for links between them ([brainstorm](../brainstorm/2027-01-01_frequency.md)). With 10 things there are hundreds of possible links, so some look strong by chance alone. Habits also have fixed times: coffee in the morning and a headache in the afternoon always sit "4 h apart", with no link between them.

## Decision
**File.** `/var/lib/apps/frequency/frequency.json`: `{ version: 1, things: [{ id, name, emoji, color, created }], entries: [{ id, thing, at, note }] }`. Times are epoch ms, `note` is `""` when unset, entries are sorted by `at`. Deleting a thing deletes its entries, after a confirm.

**Tracked days.** Local calendar days with at least one entry of any thing. Today is left out of patterns because it isn't over. A thing counts from its first day (the earlier of `created` and its first entry); before that it is unknown, not 0.

**Tests.** Pure code in the app, no dependency:

| Kind | Pairs | Compares |
|------|-------|----------|
| Same day | unordered | the average count of B on days with more A than usual (above A's median) against the other days |
| Next day | ordered, and a thing with itself | the same, with B taken from the day after; both days must be tracked |
| Within hours | ordered | the share of B entries that have an A in the band before them: 0–1, 1–2, 2–4 or 4–8 h |

- **Chance.** Each result is compared with shuffled data (a permutation test, two-sided for the day tests, seeded so the same data always gives the same answer). The hours test shuffles whole days of A and keeps the clock times, so a fixed daily routine alone never counts as a link. It takes the best band in every shuffle too, so trying four bands isn't rewarded.
- **Many pairs.** Benjamini–Hochberg at 10% across all tests run. Only what passes is shown.
- **Enough data.** At least 14 shared tracked days and 5 days in each group; for hours, at least 10 B entries. Below that the app says how many more days it needs.
- **Wording.** Plain sentences with the numbers behind them, always as a link and never as a cause. No p-values in the main text.

## Alternatives Considered
- **Correlation coefficient (Pearson, Spearman).** Small counts with many ties suit it badly, and "0.42" means nothing to the reader.
- **Fixed cut-offs ("30% more").** Simple, but reports chance as a pattern with little data and many things.
- **Hours against a uniform day.** Every pair of daily habits would show up as a link.
- **A statistics library.** The code needed is small.

## Consequences
- Real but weak links stay hidden until there is enough data.
- Two things that both slowly rise over months can still show as linked: shuffling days doesn't remove a trend.
- Forgotten single logs count as 0 when something else was logged that day.

## Revision 2027-01-01 (build)
Filled in while building, the decision unchanged ([how it works](../apps/frequency.md#patterns)):

- **Same day, which thing splits the days.** The pair has no direction and the test does, so the thing whose median splits the days more evenly splits them.
- **Best band.** The band with the most hits above what shuffles give on average, not the highest share: the 4–8 h band would win on its length alone.
- **Hours data.** The 14 shared tracked days hold for the hours test too, next to the 10 B entries.
- **Left out of the tests.** A day test whose B never changes, and an hours test without an entry of A: neither can find anything.
- **Shuffles.** A test stops once 20 shuffles were at least as strong as the data; otherwise it runs 50 shuffles per planned test, at least 1,999.
- **Where it runs.** In a worker: a year of 10 things takes 0.6–1 s.
- **Days with only B.** A same-day test leaves out the days on which B was the only thing logged. Leaving out empty days means such a day is tracked because of B alone, which made unrelated things look negatively linked.
- **High days.** A thing done on more than half of the days and never twice a day has no day above its median. When fewer than 5 days are above it, the days at the median or above are compared with the days below. Sentences name the count instead of saying "more than usual".
