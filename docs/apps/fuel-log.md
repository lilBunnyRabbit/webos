# Fuel Log
Id `fuel-log` · Source: `src/lib/apps/user/fuel-log/` · [brainstorm](../brainstorm/2026-12-21_fuel-log.md)

## What it does

A log of fill-ups per car for anyone whose car doesn't show its consumption. Each fill takes the date, the odometer reading, the litres, whether the tank was filled to the brim, whether a fill-up before it went unlogged, an optional price (per litre or total) and an optional station. From that the app works out litres per 100 km by the full-tank method, the cost per 100 km and what was spent, per car and per fill, with hand-drawn SVG charts of the trend, the months and the months of the year.

## How it works

Pure logic is in `log.ts` (Node-tested in `log.test.ts`); the window is `fuel-log.app.svelte` with `car-view.svelte` (dashboard and list), `fill-form.svelte`, `line-chart.svelte` and `bar-chart.svelte`.

### Order

A car's fills are sorted by date, then by reading (`fills_of`, `log.ts:98`). Everything below walks that order, so editing a fill's date moves it and the intervals follow; nothing is cached or stored per interval.

### The full-tank method

`intervals_of` (`log.ts:140`) walks the sorted fills once:

| Fill | What happens |
|------|--------------|
| Before the first full fill | Ignored for consumption: there's no known tank level to measure from |
| First full fill | Becomes the baseline |
| Partial fill after a baseline | Its litres (and its cost) are carried |
| Full fill after a baseline, reading higher | Closes an interval: `km = reading − baseline reading`, `litres = carried + its litres`, `L/100 km = litres / km × 100`; it becomes the new baseline |
| Full fill at the same reading as the baseline | Drove nothing, so no interval; it becomes the new baseline and the carried litres are dropped |
| Fill marked missed, full | Closes no interval (a gap); the carried litres are dropped and it becomes the new baseline |
| Fill marked missed, partial | Closes no interval; it and the carried litres are dropped, and there's no baseline until the next full fill |

Why full-tank: between two brim fills the second one puts back exactly what was burned, partials in between included. A full-only method (ignore partials) gets an interval wrong for good after one half fill, and trip-meter km get it wrong after a forgotten reset; odometer differences don't.

An interval's `cost` is the sum of its fills' totals, or `null` when one of them has no price.

### Missed fill-ups

A fill-up that was never logged makes the next interval read low: its km are there, but the litres of the unlogged fill aren't. Every fill has "Missed a fill-up before this" (`missed`). On, the stretch the fill closes is a gap: `intervals_of` makes no interval for it, so it's out of the average, the last tanks, the cost per 100 km, the monthly and month-of-year bars and the line, with no extra filtering anywhere. Its km still count toward Distance (highest minus lowest reading), and Spent and Fuel still sum every logged fill. The first interval after a gap has `after_gap`, and the line chart starts a new segment there (`breaks`); a segment of one point draws as a dot.

`missed_hints` (`log.ts:187`) flags the closing fill of any interval under 60 % (`MISSED_SHARE`) of the distance-weighted average of the car's other intervals, once there are 3 or more (`MISSED_MIN_INTERVALS`). The row shows "Missed a fill-up?" with two buttons: "Yes, leave it out" sets `missed` on that fill (`mark_missed`), "No, it's right" sets `checked` (`mark_checked`), after which the hint never returns for that fill and its reading keeps counting, also among the others the rest are compared with. Editing the fill doesn't clear `checked` (`update_fill` spreads the form's values over the stored fill, and `FillValues` leaves `checked` out). Nothing is applied on its own, since a light-footed motorway trip can read low too.

A car's earliest fill is only the baseline, so the switch means nothing there: the form hides it when no other fill of the car is dated at or before the fill's date (`odometer_bounds` finds no lower reading), `read_draft` saves `missed` as false there, `intervals_of` sets no gap without a measurement before it, and the row ignores a stored flag on it.

A full fill after a missed partial one is a fresh baseline with no interval; `restarts_of` (`log.ts:201`) finds those and the row says "New start after a missed fill-up" instead of a bare "Full".

Rejected: the switch alone (a forgotten miss pulls the averages down unseen), auto-marking (it guesses), estimating the missing litres from the average (invented numbers in the totals). Round 2's "Tank was full before this fill" was removed in the same round: a car's first fill is always only the baseline.

### Headline numbers

`stats_of` (`log.ts:227`):

| Number | How |
|--------|-----|
| Average | Total litres over total km of every interval, × 100. Weighted by distance, not a mean of the intervals' L/100 km, so a short tank doesn't count as much as a long one |
| Last 3 tanks | The same over the last three intervals |
| Last tank | The last interval's L/100 km |
| Cost per 100 km | Total cost over total km of the intervals with a cost |
| Distance | Highest reading minus lowest, gaps included |
| Fuel, Spent | Every fill's litres and every priced fill's total, partials and fills before the baseline included |
| Pending | Litres of partial fills after the last full one, shown as a line under the tiles; 0 when a missed fill follows the last full one, as those litres are dropped |

### Price

A fill stores what was typed: `{ kind: "per-litre" | "total", amount }`, or `null`. The other is derived from the litres (`total_of`, `per_litre_of`), so a typed total stays exact to the cent. The total is read with IOU's `parse_amount` (currency decimals, thousand separators); the price per litre with `parse_decimal` (`log.ts:321`), since pumps show a decimal more than the currency has (1,659 €). A new fill starts with the price kind of the car's last priced fill (`new_draft`, `log.ts:395`).

### The reading check

`odometer_bounds` (`log.ts:102`): the highest reading of the car's fills dated at or before the new date, and the lowest of those after it (the edited fill itself left out). `read_draft` (`log.ts:358`) rejects a reading outside them, naming the reading it collides with. Equal readings pass.

`parse_decimal` takes `45,3` and `45.3`; with both separators the last is the decimal point. For the odometer a lone separator followed by exactly three digits groups thousands (`123.456` is 123 456 km); for litres and prices it's always the decimal point. Editing a fill writes its reading back so it reads the same: `draft_of` (`log.ts:382`) pads a three-digit fraction to four (`1234.567` becomes `1234.5670`), else it would save as 1 234 567.

Saving a fill whose car or fill was deleted in another window meanwhile writes nothing: the form stays open with an error, so the typed values aren't lost.

### Charts

- Litres per 100 km: one point per interval with a dashed line at the average, broken at gaps. The y range hugs the data (padded 15 %, floored at 0) instead of starting at zero, so 6.1 to 6.9 doesn't draw flat. Needs two intervals.
- Litres per 100 km per month: the last 12 calendar months ending this month (`consumption_per_month`, `log.ts:269`). An interval counts in the month of the fill that closes it, and a month is its intervals' litres over their km, weighted by distance like the average. A month without a closing fill has no bar.
- Spend per month: the same 12 months (`spend_per_month`, `log.ts:250`), unpriced fills count 0. Without a priced fill in those months it shows the "Add a price" hint, not an empty chart.
- Price per litre: one point per priced fill.
- By month of year: every interval grouped by the calendar month of its closing fill across years, weighted by distance (`consumption_by_month_of_year`, `log.ts:279`). It returns null, and the chart is hidden, until the closing fills span more than 12 months: with less, every month holds one year and the chart would repeat the monthly one. Without it the price chart takes the full row.

Bars start at zero, so a month 0.3 L/100 km above another is a short step; the exact value is in each bar's tooltip.

Line points are evenly spaced by index, not by date; the ticks name the first and last date (and the middle one from five points on, so a long first date has room), the first left-aligned and the last right-aligned so neither runs past the card. The SVGs stretch with the card (`preserveAspectRatio="none"`, non-scaling strokes) and labels live in HTML, the way Throne Log draws its charts; the components are Fuel Log's own (a level line, a range that isn't zero-based, formatted labels).

### Fill rows

The litres per 100 km leads each row, so the list reads as a column of numbers to compare: on the left, right-aligned, with the difference from the car's average under it (`format_difference`: rounded to 0.1, `+` above in the error colour, `−` below in the success colour, `±0.0` neutral; shown from two intervals on, since with one it's always zero). A row without a measurement shows its state in that slot instead, in muted text: Start (the first full fill), Partial, Gap (marked missed), New start (the full fill after a missed partial) or Full.

- Below `@3xl` (phones, narrow windows): the date with the total paid on the right, the station under it, then one wrapping mono line of the km driven (the reading for a fill that closes nothing), the litres, the price per litre and the interval's cost per 100 km. Each item wraps whole, so nothing truncates at 390 px.
- From `@3xl`: a table with a header row and one column each for L/100 km, the difference, the date (with the reading under it), the station, km driven, litres, price per litre, paid and cost per 100 km; a value a row doesn't have is "–". The column template is one `COLUMNS` string shared by the header and the rows.

A Gap row says "Missed fill-up before" (or "Partial, missed fill-up before") under the station, a New start row "After a missed fill-up". A flagged interval gets the hint under its row in a tinted strip with its two buttons (a sibling of the row button, not inside it). The whole row is the button that opens the fill.

### Stations

`stations_of` (`log.ts:302`): every station name across all cars, case-insensitive, most used first, then most recent. The form shows up to five that contain what's typed as buttons under the field, and hides them once the field matches one exactly.

## Data

`/var/lib/apps/fuel-log/fuel-log.json` through `storage.file()`, validated by `FuelFileSchema` on load:

```json
{
  "version": 1,
  "currency": "EUR",
  "cars": [{ "id": "…", "name": "Golf" }],
  "fills": [
    { "id": "…", "car": "…", "at": 1788343200000, "odometer": 43270, "litres": 44.8, "full": true, "missed": false, "checked": false,
      "price": { "kind": "total", "amount": 72.3 }, "station": "Shell" }
  ]
}
```

`missed` and `checked` default to false, so files from before them load unchanged and `version` stays 1. A car's `start` (round 2's started-full reading) is stripped on load and gone at the next write. `at` is ms since the epoch (local date and time from the form). Litres and km only. One currency for the whole app (menu › Currency), shown with `Intl.NumberFormat`; changing it converts nothing. Deleting a car deletes its fills. The selected car is per window (`storage.window("car")`). No props, no shell commands, no widget.

## Dependencies & licences

None. Currency list, names and decimals come from IOU's `ledger.ts` (`currency_codes`, `currency_name`, `fraction_digits`, `parse_amount`).

## Limits

- Fills before a car's first full tank never count toward consumption.
- Deleting a full fill in the middle merges its two intervals and drops its litres, so the merged interval under-counts. That's the method: the fill was the only record of that fuel.
- A missed fill-up nobody marks pulls the averages down; the hint only catches it from 3 intervals on, and only when it reads under 60 % of the rest.
- No export, no notes, no km/L or mpg.

## Decisions

- [2026-12-21 brainstorm](../brainstorm/2026-12-21_fuel-log.md): full-tank method with partials carried, odometer readings, several cars, price per litre or total, station suggestions, one app currency, the dashboard, no widget or shell commands.
- [Round 2, 2026-12-22](../brainstorm/2026-12-21_fuel-log.md#round-2-2026-12-22-first-fill-per-fill-stats-month-trends): started full with km on the earliest fill, stats on each row with the difference from the average, litres per 100 km per month, month of year past 12 months.
- [Round 3, 2026-12-22](../brainstorm/2026-12-21_fuel-log.md#round-3-2026-12-22-missed-fill-ups): "Missed a fill-up before this" as a gap out of every average and chart, the hint with one-tap mark, started full removed.
