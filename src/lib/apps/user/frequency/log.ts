import { z } from "zod";
import { day_key } from "$lib/core/utils/date";
import { ProfileColor } from "../throne-log/log";

export const LOG_FILE = "frequency.json";

export const ThingSchema = z.object({
  id: z.string(),
  name: z.string(),
  emoji: z.string(),
  color: z.enum(ProfileColor),
  created: z.number(),
});
export type Thing = z.infer<typeof ThingSchema>;

export const EntrySchema = z.object({
  id: z.string(),
  thing: z.string(),
  at: z.number(),
  note: z.string(),
});
export type Entry = z.infer<typeof EntrySchema>;

export const LogFileSchema = z.object({
  version: z.literal(1),
  things: z.array(ThingSchema),
  entries: z.array(EntrySchema),
});
export type LogFile = z.infer<typeof LogFileSchema>;

export const EMPTY_FILE: LogFile = { version: 1, things: [], entries: [] };

export type ThingDraft = Pick<Thing, "name" | "emoji" | "color">;
export type EntryDraft = Pick<Entry, "at" | "note">;

export const DEFAULT_EMOJI = "✅";

/**
 * A copy without the file's reactive proxies, which are slow to count through. Copied by hand: with a year of entries
 * `$state.snapshot` takes several times as long, on every tap.
 */
export function plain_log({ things, entries }: LogFile): LogFile {
  return {
    version: 1,
    things: things.map(({ id, name, emoji, color, created }) => ({ id, name, emoji, color, created })),
    entries: entries.map(({ id, thing, at, note }) => ({ id, thing, at, note })),
  };
}

function clean_thing(draft: ThingDraft): ThingDraft {
  return { name: draft.name.trim().slice(0, 40), emoji: [...draft.emoji.trim()].slice(0, 4).join("") || DEFAULT_EMOJI, color: draft.color };
}

export function has_thing(file: LogFile, id: string): boolean {
  return file.things.some((thing) => thing.id === id);
}

export function add_thing(file: LogFile, draft: ThingDraft, id: string, created: number): LogFile {
  return { ...file, things: [...file.things, { id, ...clean_thing(draft), created }] };
}

export function update_thing(file: LogFile, id: string, draft: ThingDraft): LogFile {
  return { ...file, things: file.things.map((thing) => (thing.id === id ? { ...thing, ...clean_thing(draft) } : thing)) };
}

export function remove_thing(file: LogFile, id: string): LogFile {
  return { ...file, things: file.things.filter((thing) => thing.id !== id), entries: file.entries.filter((entry) => entry.thing !== id) };
}

/**
 * Adds the entry, or replaces the one with its id, in time order. One function for a new log, an edit and an undone
 * delete, so an edit isn't lost when the entry was deleted in another window meanwhile. An entry of a thing that no
 * longer exists is refused: the same file comes back.
 */
export function save_entry(file: LogFile, entry: Entry): LogFile {
  if (!has_thing(file, entry.thing)) return file;
  const saved = { ...entry, note: entry.note.trim() };
  const rest = file.entries.filter((other) => other.id !== entry.id);
  // New entries are nearly always the latest, so the search starts from the end.
  let index = rest.length;
  while (index > 0 && rest[index - 1].at > saved.at) index--;
  return { ...file, entries: [...rest.slice(0, index), saved, ...rest.slice(index)] };
}

export function remove_entry(file: LogFile, id: string): LogFile {
  return { ...file, entries: file.entries.filter((entry) => entry.id !== id) };
}

export function entry_error(draft: EntryDraft, now: number): string | null {
  if (!Number.isFinite(draft.at)) return "Pick when it happened.";
  if (draft.at > now) return "That's in the future.";
  return null;
}

/** Each thing's entries, oldest first. Entries of things that don't exist are left out. */
export function entries_by_thing(file: LogFile): Map<string, Entry[]> {
  const grouped = new Map<string, Entry[]>(file.things.map((thing) => [thing.id, []]));
  for (const entry of file.entries) grouped.get(entry.thing)?.push(entry);
  return grouped;
}

const key_of = (at: number) => day_key(new Date(at));

/** Local days with at least one entry of any thing, oldest first. */
export function tracked_days(by_thing: Map<string, Entry[]>): string[] {
  const days = new Set<string>();
  for (const entries of by_thing.values()) for (const entry of entries) days.add(key_of(entry.at));
  return [...days].sort();
}

/** The day a thing's counts start: when it was made, or its first entry if that's earlier. Unknown before it. */
export function first_day(thing: Thing, entries: Entry[]): string {
  return key_of(Math.min(thing.created, entries[0]?.at ?? Infinity));
}

export interface DayCount {
  day: string;
  count: number;
}

/** A thing's count on each of its tracked days, without today: it isn't over yet. */
export function tracked_counts(thing: Thing, entries: Entry[], tracked: string[], now: number): DayCount[] {
  const from = first_day(thing, entries);
  const today = key_of(now);
  const counts = count_days(entries);
  return tracked.filter((day) => day >= from && day < today).map((day) => ({ day, count: counts.get(day) ?? 0 }));
}

function count_days(entries: Entry[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const day = key_of(entry.at);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return counts;
}

export interface ThingStats {
  today: number;
  total: number;
  /** Per tracked day, `null` until one is over. */
  average: number | null;
  days: number;
  last: Entry | null;
}

export function stats_of(thing: Thing, entries: Entry[], tracked: string[], now: number): ThingStats {
  const counts = tracked_counts(thing, entries, tracked, now);
  const sum = counts.reduce((total, { count }) => total + count, 0);
  return {
    today: today_count(entries, now),
    total: entries.length,
    average: counts.length ? sum / counts.length : null,
    days: counts.length,
    last: entries.at(-1) ?? null,
  };
}

export function today_count(entries: Entry[], now: number): number {
  const today = key_of(now);
  let count = 0;
  for (let i = entries.length - 1; i >= 0 && key_of(entries[i].at) >= today; i--) if (key_of(entries[i].at) === today) count++;
  return count;
}

/** The last `days` calendar days, today included, oldest first. */
export function per_day(entries: Entry[], now: number, days: number): DayCount[] {
  const counts = count_days(entries);
  const today = new Date(now);
  return Array.from({ length: days }, (_, i) => {
    const day = day_key(new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1 - i)));
    return { day, count: counts.get(day) ?? 0 };
  });
}

export function per_hour(entries: Entry[]): number[] {
  const hours = Array.from({ length: 24 }, () => 0);
  for (const entry of entries) hours[new Date(entry.at).getHours()]++;
  return hours;
}

export interface DayGroup {
  day: string;
  entries: Entry[];
}

/** The newest `limit` entries grouped by day, newest first. */
export function history_of(entries: Entry[], limit: number): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const entry of entries.slice(-limit).reverse()) {
    const day = key_of(entry.at);
    if (groups.at(-1)?.day === day) groups.at(-1)!.entries.push(entry);
    else groups.push({ day, entries: [entry] });
  }
  return groups;
}

export function date_of(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
}

export function next_day(day: string): string {
  const date = date_of(day);
  return day_key(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1));
}

export function format_day(day: string, options: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }): string {
  return date_of(day).toLocaleDateString(undefined, options);
}

export function format_times(count: number): string {
  return `${count} ${count === 1 ? "time" : "times"}`;
}

/** One decimal, without a trailing `.0`. A small average that isn't zero never reads as `0`. */
export function format_average(value: number): string {
  if (value > 0 && value < 0.05) return "under 0.1";
  return String(Math.round(value * 10) / 10);
}
