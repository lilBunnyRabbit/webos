# Fuel Log
Id `fuel-log` · Source: `src/lib/apps/user/fuel-log/` · [brainstorm](../brainstorm/2026-12-21_fuel-log.md)

## What it does

A log of fill-ups per car for anyone whose car doesn't show its consumption. Each fill takes the date, the odometer reading, the litres, whether the tank was filled to the brim, an optional price (per litre or total) and an optional station. From that the app works out litres per 100 km by the full-tank method, the cost per 100 km and what was spent, per car, with three hand-drawn SVG charts.

## How it works

Pure logic is in `log.ts` (Node-tested in `log.test.ts`); the window is `fuel-log.app.svelte` with `car-view.svelte` (dashboard and list), `fill-form.svelte`, `line-chart.svelte` and `bar-chart.svelte`.

### Order

A car's fills are sorted by date, then by reading (`fills_of`, `log.ts:83`). Everything below walks that order, so editing a fill's date moves it and the intervals follow; nothing is cached or stored per interval.

### The full-tank method

`intervals_of` (`log.ts:122`) walks the sorted fills once:

| Fill | What happens |
|------|--------------|
| Before the first full fill | Ignored for consumption: there's no known tank level to measure from |
| First full fill | Becomes the baseline |
| Partial fill after a baseline | Its litres (and its cost) are carried |
| Full fill after a baseline, reading higher | Closes an interval: `km = reading − baseline reading`, `litres = carried + its litres`, `L/100 km = litres / km × 100`; it becomes the new baseline |
| Full fill at the same reading as the baseline | Drove nothing, so no interval; it becomes the new baseline and the carried litres are dropped |

Why full-tank: between two brim fills the second one puts back exactly what was burned, partials in between included. A full-only method (ignore partials) gets an interval wrong for good after one half fill, and trip-meter km get it wrong after a forgotten reset; odometer differences don't.

An interval's `cost` is the sum of its fills' totals, or `null` when one of them has no price.

### Headline numbers

`stats_of` (`log.ts:164`):

| Number | How |
|--------|-----|
| Average | Total litres over total km of every interval, × 100. Weighted by distance, not a mean of the intervals' L/100 km, so a short tank doesn't count as much as a long one |
| Last 3 tanks | The same over the last three intervals |
| Last tank | The last interval's L/100 km |
| Cost per 100 km | Total cost over total km of the intervals with a cost |
| Distance | Highest reading minus lowest |
| Fuel, Spent | Every fill's litres and every priced fill's total, partials and fills before the baseline included |
| Pending | Litres of partial fills after the last full one, shown as a line under the tiles |

### Price

A fill stores what was typed: `{ kind: "per-litre" | "total", amount }`, or `null`. The other is derived from the litres (`total_of`, `per_litre_of`), so a typed total stays exact to the cent. The total is read with IOU's `parse_amount` (currency decimals, thousand separators); the price per litre with `parse_decimal` (`log.ts:223`), since pumps show a decimal more than the currency has (1,659 €). A new fill starts with the price kind of the car's last priced fill (`new_draft`, `log.ts:295`).

### The reading check

`odometer_bounds` (`log.ts:87`): the highest reading of the car's fills dated at or before the new date, and the lowest of those after it (the edited fill itself left out). `read_draft` (`log.ts:259`) rejects a reading outside them, naming the reading it collides with. Equal readings pass.

`parse_decimal` takes `45,3` and `45.3`; with both separators the last is the decimal point. For the odometer a lone separator followed by exactly three digits groups thousands (`123.456` is 123 456 km); for litres and prices it's always the decimal point. Editing a fill writes its reading back so it reads the same: `draft_of` (`log.ts:283`) pads a three-digit fraction to four (`1234.567` becomes `1234.5670`), else it would save as 1 234 567.

Saving a fill whose car or fill was deleted in another window meanwhile writes nothing: the form stays open with an error, so the typed values aren't lost.

### Charts

- Litres per 100 km: one point per interval with a dashed line at the average. The y range hugs the data (padded 15 %, floored at 0) instead of starting at zero, so 6.1 to 6.9 doesn't draw flat. Needs two intervals.
- Spend per month: the last 12 calendar months ending this month (`spend_per_month`, `log.ts:186`), unpriced fills count 0. Without a priced fill in those months it shows the "Add a price" hint, not an empty chart.
- Price per litre: one point per priced fill.

Points are evenly spaced by index, not by date; the ticks name the first and last date (and the middle one from five points on, so a long first date has room), the first left-aligned and the last right-aligned so neither runs past the card. The SVGs stretch with the card (`preserveAspectRatio="none"`, non-scaling strokes) and labels live in HTML, the way Throne Log draws its charts; the components are Fuel Log's own (a level line, a range that isn't zero-based, formatted labels).

### Stations

`stations_of` (`log.ts:204`): every station name across all cars, case-insensitive, most used first, then most recent. The form shows up to five that contain what's typed as buttons under the field, and hides them once the field matches one exactly.

## Data

`/var/lib/apps/fuel-log/fuel-log.json` through `storage.file()`, validated by `FuelFileSchema` on load:

```json
{
  "version": 1,
  "currency": "EUR",
  "cars": [{ "id": "…", "name": "Golf" }],
  "fills": [
    { "id": "…", "car": "…", "at": 1788343200000, "odometer": 43270, "litres": 44.8, "full": true,
      "price": { "kind": "total", "amount": 72.3 }, "station": "Shell" }
  ]
}
```

`at` is ms since the epoch (local date and time from the form). Litres and km only. One currency for the whole app (menu › Currency), shown with `Intl.NumberFormat`; changing it converts nothing. Deleting a car deletes its fills. The selected car is per window (`storage.window("car")`). No props, no shell commands, no widget.

## Dependencies & licences

None. Currency list, names and decimals come from IOU's `ledger.ts` (`currency_codes`, `currency_name`, `fraction_digits`, `parse_amount`).

## Limits

- Fills before a car's first full tank never count toward consumption.
- Deleting a full fill in the middle merges its two intervals and drops its litres, so the merged interval under-counts. That's the method: the fill was the only record of that fuel.
- A missed fill (one never logged) makes the next interval read high; there's no "missed fill" flag yet.
- No export, no notes, no km/L or mpg.

## Decisions

- [2026-12-21 brainstorm](../brainstorm/2026-12-21_fuel-log.md): full-tank method with partials carried, odometer readings, several cars, price per litre or total, station suggestions, one app currency, the dashboard, no widget or shell commands.
