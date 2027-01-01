# Frequency
**Date:** 2027-01-01
**Participants:** owner, Claude

## Context
Owner: "I want a new app. Lets call it frequency. super simple. unnamed frequency as in how many times i eat a day (that would be one frequency tracking). and then correlating with other frequencies and tracking patterns."

Nearest apps: Time Since (`src/lib/apps/user/time-since/`) counts up from the last time and has no counts per day; Throne Log (`src/lib/apps/user/throne-log/`) is one fixed topic. Neither compares two things. Throne Log and Fuel Log each carry their own, nearly identical bar and line charts.

## Decisions
- **Things.** You make a list of things ("Ate", "Coffee", "Headache"), each with a name, emoji and colour.
- **A log (decided).** One tap saves the time. An optional short note can be added to an entry afterwards. Undo, edit the time, add a past one. Notes are for reading only and never used in patterns. Rejected: only the time; an amount per entry (more to fill in and explain).
- **Patterns (decided).** Same day, next day, and within hours ("Headache usually comes 2–4 h after Coffee"), told in words. Method in [ADR-105](../adrs/105-frequency-patterns.md). Rejected: same and next day only; comparing by eye only.
- **Empty days (decided).** A day with no logs at all counts as "didn't track" and is left out. When anything was logged that day, the other things count as 0. Rejected: every day counts (forgotten days make false patterns); marking days by hand.
- **Ways in (decided).** Nothing extra: no widget, no shell commands, no reminder.
- **Charts (decided).** One shared bar chart and line chart in `$kit/components/chart/`, in their own `refactor:` commit first, used by Throne Log, Fuel Log and Frequency. Rejected: a third copy.
- **Data.** `storage.file()`, `/var/lib/apps/frequency/frequency.json`, the same pattern as Throne Log.
- Used mostly on a phone: designed at 390 px first. Owner's own request, no extra credit.

## Key takeaways
- Logging has to stay one tap; everything else is optional.
- The app says nothing rather than show a pattern that could be chance.

## Action items
- [x] Shared kit chart (`refactor:`)
- [x] Frequency (`feat:`), [page](../apps/frequency.md)
- Push once built, reviewed and checked (owner: "push when done").

## Next session topics
- Widget, shell commands, reminder, amounts per entry, export.
