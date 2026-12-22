import { z } from "zod";
import { pad2 } from "$lib/core/utils";
import { fraction_digits, parse_amount } from "$lib/apps/user/iou/ledger";

export const LOG_FILE = "fuel-log.json";
export const DEFAULT_CURRENCY = "EUR";

export const PriceKind = { PER_LITRE: "per-litre", TOTAL: "total" } as const;
export type PriceKind = (typeof PriceKind)[keyof typeof PriceKind];

const CurrencySchema = z.string().regex(/^[A-Z]{3}$/);

export const CarSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** The reading at which the tank was full before the car's earliest fill, when the owner says so. */
  start: z.number().min(0).optional(),
});
export type Car = z.infer<typeof CarSchema>;

export const PriceSchema = z.object({ kind: z.enum(PriceKind), amount: z.number().positive() });
export type Price = z.infer<typeof PriceSchema>;

export const FillSchema = z.object({
  id: z.string(),
  car: z.string(),
  at: z.number(),
  odometer: z.number().min(0),
  litres: z.number().positive(),
  full: z.boolean(),
  /** What was typed: the price per litre or the total paid. The other is worked out from the litres. */
  price: PriceSchema.nullable(),
  station: z.string(),
});
export type Fill = z.infer<typeof FillSchema>;

export const FuelFileSchema = z.object({
  version: z.literal(1),
  currency: CurrencySchema,
  cars: z.array(CarSchema),
  fills: z.array(FillSchema),
});
export type FuelFile = z.infer<typeof FuelFileSchema>;

export const EMPTY_FILE: FuelFile = { version: 1, currency: DEFAULT_CURRENCY, cars: [], fills: [] };

export type FillValues = Omit<Fill, "id" | "car">;

export function add_car(file: FuelFile, name: string, id: string): FuelFile {
  return { ...file, cars: [...file.cars, { id, name: name.trim().slice(0, 40) }] };
}

export function rename_car(file: FuelFile, id: string, name: string): FuelFile {
  if (!name.trim()) return file;
  return { ...file, cars: file.cars.map((car) => (car.id === id ? { ...car, name: name.trim().slice(0, 40) } : car)) };
}

export function remove_car(file: FuelFile, id: string): FuelFile {
  return { ...file, cars: file.cars.filter((car) => car.id !== id), fills: file.fills.filter((fill) => fill.car !== id) };
}

export function set_start(file: FuelFile, id: string, start: number | null): FuelFile {
  return {
    ...file,
    cars: file.cars.map((car) => (car.id !== id ? car : start === null ? { id: car.id, name: car.name } : { id: car.id, name: car.name, start })),
  };
}

export function car_name_taken(file: FuelFile, name: string, except?: string): boolean {
  const key = name.trim().toLocaleLowerCase();
  return file.cars.some((car) => car.id !== except && car.name.trim().toLocaleLowerCase() === key);
}

export function set_currency(file: FuelFile, currency: string): FuelFile {
  return CurrencySchema.safeParse(currency).success ? { ...file, currency } : file;
}

function clean_fill(values: FillValues): FillValues {
  return { ...values, station: values.station.trim().slice(0, 60) };
}

export function add_fill(file: FuelFile, car: string, values: FillValues, id: string): FuelFile {
  if (!file.cars.some((c) => c.id === car)) return file;
  return { ...file, fills: [...file.fills, { id, car, ...clean_fill(values) }] };
}

export function update_fill(file: FuelFile, id: string, values: FillValues): FuelFile {
  return { ...file, fills: file.fills.map((fill) => (fill.id === id ? { ...fill, ...clean_fill(values) } : fill)) };
}

export function remove_fill(file: FuelFile, id: string): FuelFile {
  return { ...file, fills: file.fills.filter((fill) => fill.id !== id) };
}

export function fills_of(file: FuelFile, car: string): Fill[] {
  return file.fills.filter((fill) => fill.car === car).sort((a, b) => a.at - b.at || a.odometer - b.odometer);
}

export function odometer_bounds(fills: Fill[], at: number, except?: string): { min: number | null; max: number | null } {
  let min: number | null = null;
  let max: number | null = null;
  for (const fill of fills) {
    if (fill.id === except) continue;
    if (fill.at <= at) min = min === null ? fill.odometer : Math.max(min, fill.odometer);
    else max = max === null ? fill.odometer : Math.min(max, fill.odometer);
  }
  return { min, max };
}

export function total_of(fill: Pick<Fill, "litres" | "price">): number | null {
  if (!fill.price) return null;
  return fill.price.kind === PriceKind.TOTAL ? fill.price.amount : fill.price.amount * fill.litres;
}

export function per_litre_of(fill: Pick<Fill, "litres" | "price">): number | null {
  if (!fill.price) return null;
  return fill.price.kind === PriceKind.PER_LITRE ? fill.price.amount : fill.price.amount / fill.litres;
}

export interface Interval {
  from_odometer: number;
  to: Fill;
  km: number;
  litres: number;
  l_per_100: number;
  cost: number | null;
}

/**
 * Full-tank method. The first full fill only sets the baseline; partial fills carry their litres to the next full
 * fill; fills before the first full one count toward nothing. A full fill at the same reading as the last full one
 * drove nothing, so it becomes the new baseline and its litres count toward no interval. A `start` reading below the
 * earliest fill is a full tank before it, so the earliest fill already closes (or carries toward) an interval.
 */
export function intervals_of(fills: Fill[], start: number | null = null): Interval[] {
  const intervals: Interval[] = [];
  let base: { odometer: number } | null = start !== null && fills.length > 0 && start < fills[0].odometer ? { odometer: start } : null;
  let litres = 0;
  let cost: number | null = 0;
  for (const fill of fills) {
    if (!base) {
      if (fill.full) base = fill;
      continue;
    }
    litres += fill.litres;
    const total = total_of(fill);
    cost = cost === null || total === null ? null : cost + total;
    if (!fill.full) continue;
    const km = fill.odometer - base.odometer;
    if (km > 0) intervals.push({ from_odometer: base.odometer, to: fill, km, litres, l_per_100: (litres / km) * 100, cost });
    base = fill;
    litres = 0;
    cost = 0;
  }
  return intervals;
}

// Weighted by distance (total litres over total km), not a mean of the intervals.
export function consumption(intervals: Interval[]): number | null {
  const km = intervals.reduce((sum, interval) => sum + interval.km, 0);
  return km > 0 ? (intervals.reduce((sum, interval) => sum + interval.litres, 0) / km) * 100 : null;
}

export interface Stats {
  average: number | null;
  recent: number | null;
  last: number | null;
  km: number;
  litres: number;
  spent: number;
  cost_per_100: number | null;
  pending: number;
}

export const RECENT = 3;

export function stats_of(fills: Fill[], intervals = intervals_of(fills)): Stats {
  const first = intervals[0]?.from_odometer;
  const priced = intervals.filter((interval) => interval.cost !== null);
  const priced_km = priced.reduce((sum, interval) => sum + interval.km, 0);
  const last_full = fills.map((fill) => fill.full).lastIndexOf(true);
  const readings = [...fills.map((fill) => fill.odometer), ...(first === undefined ? [] : [first])];
  return {
    average: consumption(intervals),
    recent: consumption(intervals.slice(-RECENT)),
    last: intervals.at(-1)?.l_per_100 ?? null,
    km: readings.length > 1 ? Math.max(...readings) - Math.min(...readings) : 0,
    litres: fills.reduce((sum, fill) => sum + fill.litres, 0),
    spent: fills.reduce((sum, fill) => sum + (total_of(fill) ?? 0), 0),
    cost_per_100: priced_km > 0 ? (priced.reduce((sum, interval) => sum + interval.cost!, 0) / priced_km) * 100 : null,
    pending: last_full === -1 ? 0 : fills.slice(last_full + 1).reduce((sum, fill) => sum + fill.litres, 0),
  };
}

export interface MonthSpend {
  month: string;
  spent: number;
}

export function spend_per_month(fills: Fill[], now: number, months = 12): MonthSpend[] {
  const sums = new Map<string, number>();
  for (const fill of fills) {
    const key = month_key(fill.at);
    sums.set(key, (sums.get(key) ?? 0) + (total_of(fill) ?? 0));
  }
  const today = new Date(now);
  return Array.from({ length: months }, (_, i) => {
    const key = month_key(new Date(today.getFullYear(), today.getMonth() - (months - 1 - i), 1).getTime());
    return { month: key, spent: sums.get(key) ?? 0 };
  });
}

export interface MonthConsumption {
  month: string;
  l_per_100: number | null;
}

// An interval counts in the month of the fill that closes it; each month is weighted by distance, like the average.
export function consumption_per_month(intervals: Interval[], now: number, months = 12): MonthConsumption[] {
  const groups = group_by(intervals, (interval) => month_key(interval.to.at));
  const today = new Date(now);
  return Array.from({ length: months }, (_, i) => {
    const key = month_key(new Date(today.getFullYear(), today.getMonth() - (months - 1 - i), 1).getTime());
    return { month: key, l_per_100: consumption(groups.get(key) ?? []) };
  });
}

/** Every January together, every February together, across years. Null until the intervals span more than 12 months. */
export function consumption_by_month_of_year(intervals: Interval[]): (number | null)[] | null {
  const indices = intervals.map((interval) => month_index(interval.to.at));
  if (indices.length === 0 || Math.max(...indices) - Math.min(...indices) < 12) return null;
  const groups = group_by(intervals, (interval) => new Date(interval.to.at).getMonth());
  return Array.from({ length: 12 }, (_, month) => consumption(groups.get(month) ?? []));
}

function group_by<K>(intervals: Interval[], key: (interval: Interval) => K): Map<K, Interval[]> {
  const groups = new Map<K, Interval[]>();
  for (const interval of intervals) groups.set(key(interval), [...(groups.get(key(interval)) ?? []), interval]);
  return groups;
}

function month_index(at: number): number {
  const date = new Date(at);
  return date.getFullYear() * 12 + date.getMonth();
}

function month_key(at: number): string {
  const date = new Date(at);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function stations_of(fills: Fill[]): string[] {
  const seen = new Map<string, { name: string; count: number; last: number }>();
  for (const fill of fills) {
    const name = fill.station.trim();
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    const entry = seen.get(key);
    if (entry) {
      entry.count++;
      if (fill.at >= entry.last) [entry.name, entry.last] = [name, fill.at];
    } else seen.set(key, { name, count: 1, last: fill.at });
  }
  return [...seen.values()].sort((a, b) => b.count - a.count || b.last - a.last).map((entry) => entry.name);
}

/**
 * A typed decimal: `45`, `45.3` or `45,3`. With both separators the last is the decimal point (`1.234,5`). `grouping`
 * reads a lone separator followed by exactly three digits as thousands (`123.456` km), for odometer readings.
 */
export function parse_decimal(text: string, grouping = false): number | null {
  const value = text.replace(/[\s  ']/g, "");
  if (!/^\d[\d.,]*$/.test(value) && !/^[.,]\d+$/.test(value)) return null;
  const separators = new Set(value.match(/[.,]/g) ?? []);
  let whole = value;
  let fraction = "";
  if (separators.size === 2) {
    const decimal = Math.max(value.lastIndexOf("."), value.lastIndexOf(","));
    if (value.slice(0, decimal).includes(value[decimal])) return null;
    whole = value.slice(0, decimal).replace(/[.,]/g, "");
    fraction = value.slice(decimal + 1);
  } else if (separators.size === 1) {
    const parts = value.split([...separators][0]);
    if (parts.length > 2) {
      if (!parts.slice(1).every((part) => part.length === 3)) return null;
      whole = parts.join("");
    } else if (grouping && parts[1].length === 3 && parts[0].length > 0) {
      whole = parts.join("");
    } else {
      [whole, fraction] = parts;
    }
  }
  const number = Number(`${whole || "0"}.${fraction || "0"}`);
  return Number.isFinite(number) ? number : null;
}

export interface FillDraft {
  at: number;
  odometer: string;
  litres: string;
  full: boolean;
  price_kind: PriceKind;
  price: string;
  station: string;
  /** Only asked on the car's earliest fill: the tank was full before it, this many km ago. */
  started_full: boolean;
  started_km: string;
}

export function is_earliest(fills: Fill[], at: number, except?: string): boolean {
  return !fills.some((fill) => fill.id !== except && fill.at <= at);
}

const round_km = (km: number) => Math.round(km * 1000) / 1000;

/** `start` is the car's new start reading (null clears it); left out when the fill isn't the earliest and can't change it. */
export function read_draft(
  draft: FillDraft,
  fills: Fill[],
  currency: string,
  except?: string
): { values: FillValues; start?: number | null } | { error: string } {
  if (!Number.isFinite(draft.at)) return { error: "Pick when you filled up." };
  const odometer = parse_decimal(draft.odometer, true);
  if (odometer === null) return { error: "Enter the odometer reading in km." };
  const litres = parse_decimal(draft.litres);
  if (litres === null || litres <= 0) return { error: "Enter the litres, above zero." };
  const { min, max } = odometer_bounds(fills, draft.at, except);
  if (min !== null && odometer < min) return { error: `The fill before this one read ${format_km(min)}. Check the reading or the date.` };
  if (max !== null && odometer > max) return { error: `The fill after this one read ${format_km(max)}. Check the reading or the date.` };
  let price: Price | null = null;
  if (draft.price.trim()) {
    const amount = draft.price_kind === PriceKind.TOTAL ? parse_amount(draft.price, currency) : parse_decimal(draft.price);
    if (amount === null || amount <= 0) return { error: draft.price_kind === PriceKind.TOTAL ? "Enter the total paid, or leave it empty." : "Enter the price per litre, or leave it empty." };
    price = { kind: draft.price_kind, amount };
  }
  const values = { at: draft.at, odometer, litres, full: draft.full, price, station: draft.station.trim() };
  if (!is_earliest(fills, draft.at, except)) return { values };
  if (!draft.started_full) return { values, start: null };
  const km = parse_decimal(draft.started_km);
  if (km === null || km <= 0) return { error: "Enter the km driven since the tank was full, above zero." };
  if (km > odometer) return { error: `That's more than the odometer reads (${format_km(odometer)}).` };
  return { values, start: round_km(odometer - km) };
}

/** Km since the tank was full for a draft that is (or became) the car's earliest fill with none typed, so saving keeps the car's start reading. */
export function start_prefill(draft: FillDraft, fills: Fill[], start: number | null, except?: string): string | null {
  if (start === null || draft.started_km.trim() || !is_earliest(fills, draft.at, except)) return null;
  const odometer = parse_decimal(draft.odometer, true);
  return odometer !== null && start < odometer ? String(round_km(odometer - start)) : null;
}

// The reading goes back through `parse_decimal` with grouping on, so `1234.567` would come back as thousands.
function odometer_text(odometer: number): string {
  const text = String(odometer);
  return parse_decimal(text, true) === odometer ? text : odometer.toFixed(4);
}

/** `start` is the car's start reading when this fill is its earliest. */
export function draft_of(fill: Fill, currency: string, start: number | null = null): FillDraft {
  const started_full = start !== null && start < fill.odometer;
  return {
    at: fill.at,
    odometer: odometer_text(fill.odometer),
    litres: String(fill.litres),
    full: fill.full,
    price_kind: fill.price?.kind ?? PriceKind.PER_LITRE,
    price: fill.price ? (fill.price.kind === PriceKind.TOTAL ? fill.price.amount.toFixed(fraction_digits(currency)) : String(fill.price.amount)) : "",
    station: fill.station,
    started_full,
    started_km: started_full ? String(round_km(fill.odometer - start)) : "",
  };
}

export function new_draft(fills: Fill[], now: number, start: number | null = null): FillDraft {
  const last_priced = fills.filter((fill) => fill.price).at(-1);
  return {
    at: now,
    odometer: "",
    litres: "",
    full: true,
    price_kind: last_priced?.price?.kind ?? PriceKind.PER_LITRE,
    price: "",
    station: "",
    started_full: start !== null,
    started_km: "",
  };
}

const number_format = (digits: number) => new Intl.NumberFormat([], { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function format_km(km: number): string {
  return `${number_format(0).format(km)} km`;
}

export function format_litres(litres: number): string {
  return `${number_format(2).format(litres)} L`;
}

export function format_consumption(l_per_100: number): string {
  return number_format(1).format(l_per_100);
}

export function format_money(amount: number, currency: string, whole = false): string {
  return new Intl.NumberFormat([], { style: "currency", currency, ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}) }).format(amount);
}

export function format_unit_price(amount: number, currency: string): string {
  const digits = fraction_digits(currency) + 1;
  return new Intl.NumberFormat([], { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount);
}

export function to_datetime_local(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function from_datetime_local(value: string): number {
  return value ? new Date(value).getTime() : NaN;
}

export function format_day(at: number, now: number): string {
  const date = new Date(at);
  const same_year = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(same_year ? {} : { year: "numeric" }) });
}

export function format_difference(l_per_100: number): string {
  const rounded = Math.round(l_per_100 * 10) / 10;
  return rounded === 0 ? `±${format_consumption(0)}` : `${rounded > 0 ? "+" : "−"}${format_consumption(Math.abs(rounded))}`;
}

export function month_name(index: number): string {
  return new Date(2000, index, 1).toLocaleDateString(undefined, { month: "short" });
}

export function month_label(month: string, long = false): string {
  const [year, index] = month.split("-").map(Number);
  return new Date(year, index - 1, 1).toLocaleDateString(undefined, long ? { month: "long", year: "numeric" } : { month: "short" });
}
