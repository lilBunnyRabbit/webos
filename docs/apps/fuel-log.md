# Fuel Log
Id `fuel-log` · Source: `src/lib/apps/user/fuel-log/` · [brainstorm](../brainstorm/2026-12-21_fuel-log.md)

## What it does

A log of fill-ups per car for anyone whose car doesn't show its consumption. Each fill takes the date, the odometer reading, the litres, whether the tank was filled to the brim, an optional price (per litre or total) and an optional station. From that the app works out litres per 100 km by the full-tank method, the cost per 100 km and what was spent, per car and per fill, with hand-drawn SVG charts of the trend, the months and the months of the year.

## How it works

Pure logic is in `log.ts` (Node-tested in `log.test.ts`); the window is `fuel-log.app.svelte` with `car-view.svelte` (dashboard and list), `fill-form.svelte`, `line-chart.svelte` and `bar-chart.svelte`.

### Order

A car's fills are sorted by date, then by reading (`fills_of`, `log.ts:95`). Everything below walks that order, so editing a fill's date moves it and the intervals follow; nothing is cached or stored per interval.

### The full-tank method

`intervals_of` (`log.ts:135`) walks the sorted fills once:

| Fill | What happens |
|------|--------------|
| Car has a start reading below the earliest fill | The start reading is the baseline, so the earliest fill already closes an interval (or carries, if partial) |
| Before the first full fill | Ignored for consumption: there's no known tank level to measure from |
| First full fill | Becomes the baseline |
| Partial fill after a baseline | Its litres (and its cost) are carried |
| Full fill after a baseline, reading higher | Closes an interval: `km = reading − baseline reading`, `litres = carried + its litres`, `L/100 km = litres / km × 100`; it becomes the new baseline |
| Full fill at the same reading as the baseline | Drove nothing, so no interval; it becomes the new baseline and the carried litres are dropped |

Why full-tank: between two brim fills the second one puts back exactly what was burned, partials in between included. A full-only method (ignore partials) gets an interval wrong for good after one half fill, and trip-meter km get it wrong after a forgotten reset; odometer differences don't.

An interval's `cost` is the sum of its fills' totals, or `null` when one of them has no price.

### Started full

Most people start logging at a fill where the tank was already full from the time before, and know the km since then from the trip meter. The form for a car's earliest fill (`is_earliest`, `log.ts:310`: no other fill dated at or before it) shows "Tank was full before this fill" and, on, asks for those km. `read_draft` turns them into a start reading, `odometer − km` rounded to the metre, and saves it on the car as `start`; the toggle off clears it; a fill that isn't the earliest leaves it alone. The earlier tank has no price and needs none: the interval's cost is the earliest fill's own total.

It's a reading, not km, so it survives edits: editing the earliest fill's reading moves the km (the form shows `reading − start` again), and a fill that is or becomes the earliest (new, moved back in date, or the next one after a delete) opens with the toggle on and the km prefilled as its reading minus the start (`start_prefill`, `log.ts:347`), so saving keeps the start rather than clearing it. Only turning the toggle off clears it. A start at or above the earliest reading is ignored, and the car keeps showing the hint to open its first fill. Deleting the earliest fill keeps the start, so the next fill's interval misses the deleted litres, the same limit as deleting a full fill in the middle.

Rejected: trip km on every fill (wrong for good after a forgotten reset) and asking for the old reading (the owner knows the km, not the reading).

### Headline numbers

`stats_of` (`log.ts:177`):

| Number | How |
|--------|-----|
| Average | Total litres over total km of every interval, × 100. Weighted by distance, not a mean of the intervals' L/100 km, so a short tank doesn't count as much as a long one |
| Last 3 tanks | The same over the last three intervals |
| Last tank | The last interval's L/100 km |
| Cost per 100 km | Total cost over total km of the intervals with a cost |
| Distance | Highest reading minus lowest, the start reading included |
| Fuel, Spent | Every fill's litres and every priced fill's total, partials and fills before the baseline included |
| Pending | Litres of partial fills after the last full one, shown as a line under the tiles |

### Price

A fill stores what was typed: `{ kind: "per-litre" | "total", amount }`, or `null`. The other is derived from the litres (`total_of`, `per_litre_of`), so a typed total stays exact to the cent. The total is read with IOU's `parse_amount` (currency decimals, thousand separators); the price per litre with `parse_decimal` (`log.ts:271`), since pumps show a decimal more than the currency has (1,659 €). A new fill starts with the price kind of the car's last priced fill (`new_draft`, `log.ts:375`).

### The reading check

`odometer_bounds` (`log.ts:99`): the highest reading of the car's fills dated at or before the new date, and the lowest of those after it (the edited fill itself left out). `read_draft` (`log.ts:317`) rejects a reading outside them, naming the reading it collides with. Equal readings pass.

`parse_decimal` takes `45,3` and `45.3`; with both separators the last is the decimal point. For the odometer a lone separator followed by exactly three digits groups thousands (`123.456` is 123 456 km); for litres and prices it's always the decimal point. Editing a fill writes its reading back so it reads the same: `draft_of` (`log.ts:360`) pads a three-digit fraction to four (`1234.567` becomes `1234.5670`), else it would save as 1 234 567.

Saving a fill whose car or fill was deleted in another window meanwhile writes nothing: the form stays open with an error, so the typed values aren't lost.

### Charts

- Litres per 100 km: one point per interval with a dashed line at the average. The y range hugs the data (padded 15 %, floored at 0) instead of starting at zero, so 6.1 to 6.9 doesn't draw flat. Needs two intervals.
- Litres per 100 km per month: the last 12 calendar months ending this month (`consumption_per_month`, `log.ts:219`). An interval counts in the month of the fill that closes it, and a month is its intervals' litres over their km, weighted by distance like the average. A month without a closing fill has no bar.
- Spend per month: the same 12 months (`spend_per_month`, `log.ts:200`), unpriced fills count 0. Without a priced fill in those months it shows the "Add a price" hint, not an empty chart.
- Price per litre: one point per priced fill.
- By month of year: every interval grouped by the calendar month of its closing fill across years, weighted by distance (`consumption_by_month_of_year`, `log.ts:229`). It returns null, and the chart is hidden, until the closing fills span more than 12 months: with less, every month holds one year and the chart would repeat the monthly one. Without it the price chart takes the full row.

Bars start at zero, so a month 0.3 L/100 km above another is a short step; the exact value is in each bar's tooltip.

Line points are evenly spaced by index, not by date; the ticks name the first and last date (and the middle one from five points on, so a long first date has room), the first left-aligned and the last right-aligned so neither runs past the card. The SVGs stretch with the card (`preserveAspectRatio="none"`, non-scaling strokes) and labels live in HTML, the way Throne Log draws its charts; the components are Fuel Log's own (a level line, a range that isn't zero-based, formatted labels).

### Fill rows

Each full fill that closes an interval shows, under its reading line, the km driven, its price per litre and the interval's cost per 100 km (when priced), and on the right its L/100 km and the difference from the car's average (`format_difference`: rounded to 0.1, `+` above in the error colour, `−` below in the success colour, `±0.0` neutral). The difference shows from two intervals on; with one it's always zero. The stats line wraps instead of truncating, so it fits at 390 px.

### Stations

`stations_of` (`log.ts:252`): every station name across all cars, case-insensitive, most used first, then most recent. The form shows up to five that contain what's typed as buttons under the field, and hides them once the field matches one exactly.

## Data

`/var/lib/apps/fuel-log/fuel-log.json` through `storage.file()`, validated by `FuelFileSchema` on load:

```json
{
  "version": 1,
  "currency": "EUR",
  "cars": [{ "id": "…", "name": "Golf", "start": 42750 }],
  "fills": [
    { "id": "…", "car": "…", "at": 1788343200000, "odometer": 43270, "litres": 44.8, "full": true,
      "price": { "kind": "total", "amount": 72.3 }, "station": "Shell" }
  ]
}
```

`start` is optional: the reading at which the tank was full before the earliest fill. Files without it load unchanged, so `version` stays 1. `at` is ms since the epoch (local date and time from the form). Litres and km only. One currency for the whole app (menu › Currency), shown with `Intl.NumberFormat`; changing it converts nothing. Deleting a car deletes its fills. The selected car is per window (`storage.window("car")`). No props, no shell commands, no widget.

## Dependencies & licences

None. Currency list, names and decimals come from IOU's `ledger.ts` (`currency_codes`, `currency_name`, `fraction_digits`, `parse_amount`).

## Limits

- Fills before a car's first full tank never count toward consumption, unless the car has a start reading.
- Deleting a full fill in the middle merges its two intervals and drops its litres, so the merged interval under-counts. That's the method: the fill was the only record of that fuel.
- A missed fill (one never logged) makes the next interval read high; there's no "missed fill" flag yet.
- No export, no notes, no km/L or mpg.

## Decisions

- [2026-12-21 brainstorm](../brainstorm/2026-12-21_fuel-log.md): full-tank method with partials carried, odometer readings, several cars, price per litre or total, station suggestions, one app currency, the dashboard, no widget or shell commands.
- [Round 2, 2026-12-22](../brainstorm/2026-12-21_fuel-log.md#round-2-2026-12-22-first-fill-per-fill-stats-month-trends): started full with km on the earliest fill, stats on each row with the difference from the average, litres per 100 km per month, month of year past 12 months.
