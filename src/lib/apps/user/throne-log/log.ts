import { z } from "zod";
import { pad2 } from "$lib/core/utils";
import { day_key } from "$lib/core/utils/date";

export const APP_ID = "throne-log";
export const LOG_FILE = "throne-log.json";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
export const MAX_DURATION = 4 * HOUR;

export const ProfileColor = {
  PRIMARY: "primary",
  SECONDARY: "secondary",
  TERTIARY: "tertiary",
  ACCENT: "accent",
  INFO: "info",
  SUCCESS: "success",
  WARNING: "warning",
} as const;
export type ProfileColor = (typeof ProfileColor)[keyof typeof ProfileColor];
export const PROFILE_COLORS = Object.values(ProfileColor);

export const Place = { HOME: "home", WORK: "work", ELSEWHERE: "elsewhere" } as const;
export type Place = (typeof Place)[keyof typeof Place];
export const PLACES = Object.values(Place);

export const BRISTOL_TYPES = [
  { type: 1, label: "Separate hard lumps" },
  { type: 2, label: "Lumpy sausage" },
  { type: 3, label: "Sausage with cracks" },
  { type: 4, label: "Smooth, soft sausage" },
  { type: 5, label: "Soft blobs" },
  { type: 6, label: "Mushy, ragged edges" },
  { type: 7, label: "Watery, no pieces" },
] as const;

export const RATINGS = [
  { value: 1, label: "Awful" },
  { value: 2, label: "Rough" },
  { value: 3, label: "Okay" },
  { value: 4, label: "Good" },
  { value: 5, label: "Great" },
] as const;

export const ProfileSchema = z.object({
  id: z.string(),
  name: z.string(),
  emoji: z.string(),
  color: z.enum(ProfileColor),
});
export type Profile = z.infer<typeof ProfileSchema>;

export const VisitSchema = z.object({
  id: z.string(),
  profile: z.string(),
  start: z.number(),
  duration: z.number().min(0),
  bristol: z.number().int().min(1).max(7).nullable(),
  rating: z.number().int().min(1).max(5).nullable(),
  location: z.enum(Place).nullable(),
  note: z.string(),
});
export type Visit = z.infer<typeof VisitSchema>;

export const RunningSchema = z.object({ profile: z.string(), start: z.number() });
export type Running = z.infer<typeof RunningSchema>;

export const LogFileSchema = z.object({
  version: z.literal(1),
  profiles: z.array(ProfileSchema),
  visits: z.array(VisitSchema),
  running: z.array(RunningSchema),
});
export type LogFile = z.infer<typeof LogFileSchema>;

export const EMPTY_FILE: LogFile = { version: 1, profiles: [], visits: [], running: [] };

export interface ProfileDraft {
  name: string;
  emoji: string;
  color: ProfileColor;
}

export interface VisitDraft {
  start: number;
  duration: number;
  bristol: number | null;
  rating: number | null;
  location: Place | null;
  note: string;
}

export const DEFAULT_EMOJI = "🙂";

export function next_color(profiles: Pick<Profile, "color">[]): ProfileColor {
  const used = new Set(profiles.map((profile) => profile.color));
  return PROFILE_COLORS.find((color) => !used.has(color)) ?? PROFILE_COLORS[profiles.length % PROFILE_COLORS.length];
}

export function clean_profile(draft: ProfileDraft): ProfileDraft {
  return { name: draft.name.trim().slice(0, 40), emoji: [...draft.emoji.trim()].slice(0, 4).join("") || DEFAULT_EMOJI, color: draft.color };
}

export function add_profile(file: LogFile, draft: ProfileDraft, id: string): LogFile {
  return { ...file, profiles: [...file.profiles, { id, ...clean_profile(draft) }] };
}

export function update_profile(file: LogFile, id: string, draft: ProfileDraft): LogFile {
  return { ...file, profiles: file.profiles.map((profile) => (profile.id === id ? { id, ...clean_profile(draft) } : profile)) };
}

export function remove_profile(file: LogFile, id: string): LogFile {
  return {
    ...file,
    profiles: file.profiles.filter((profile) => profile.id !== id),
    visits: file.visits.filter((visit) => visit.profile !== id),
    running: file.running.filter((timer) => timer.profile !== id),
  };
}

export function running_of(file: LogFile, profile: string): Running | null {
  return file.running.find((timer) => timer.profile === profile) ?? null;
}

export function start_timer(file: LogFile, profile: string, now: number): LogFile {
  if (running_of(file, profile) || !has_profile(file, profile)) return file;
  return { ...file, running: [...file.running, { profile, start: now }] };
}

export function cancel_timer(file: LogFile, profile: string): LogFile {
  return { ...file, running: file.running.filter((timer) => timer.profile !== profile) };
}

export function has_profile(file: LogFile, profile: string): boolean {
  return file.profiles.some((p) => p.id === profile);
}

// A timer left running for hours was forgotten, not a visit: saving it would store a duration no form can save again.
export function is_overlong(timer: Running, now: number): boolean {
  return now - timer.start > MAX_DURATION;
}

export function stop_timer(file: LogFile, profile: string, now: number, id: string): { file: LogFile; visit: Visit | null } {
  const timer = running_of(file, profile);
  if (!timer || is_overlong(timer, now)) return { file, visit: null };
  const visit: Visit = { id, profile, start: timer.start, duration: Math.max(0, now - timer.start), bristol: null, rating: null, location: null, note: "" };
  return { file: { ...cancel_timer(file, profile), visits: insert_sorted(file.visits, visit) }, visit };
}

export function clean_visit(draft: VisitDraft): VisitDraft {
  return {
    start: draft.start,
    duration: Math.max(0, Math.round(draft.duration / SECOND) * SECOND),
    bristol: draft.bristol,
    rating: draft.rating,
    location: draft.location,
    note: draft.note.trim(),
  };
}

export function add_visit(file: LogFile, profile: string, draft: VisitDraft, id: string): LogFile {
  if (!has_profile(file, profile)) return file;
  return { ...file, visits: insert_sorted(file.visits, { id, profile, ...clean_visit(draft) }) };
}

export function finish_timer(file: LogFile, profile: string, draft: VisitDraft, id: string): LogFile {
  if (!has_profile(file, profile)) return file;
  return add_visit(cancel_timer(file, profile), profile, draft, id);
}

export function update_visit(file: LogFile, id: string, draft: VisitDraft): LogFile {
  const visit = file.visits.find((v) => v.id === id);
  if (!visit) return file;
  const rest = file.visits.filter((v) => v.id !== id);
  return { ...file, visits: insert_sorted(rest, { ...visit, ...clean_visit(draft) }) };
}

export function remove_visit(file: LogFile, id: string): LogFile {
  return { ...file, visits: file.visits.filter((visit) => visit.id !== id) };
}

function insert_sorted(visits: Visit[], visit: Visit): Visit[] {
  const index = visits.findIndex((other) => other.start > visit.start);
  return index === -1 ? [...visits, visit] : [...visits.slice(0, index), visit, ...visits.slice(index)];
}

export function visit_error(draft: VisitDraft, now: number): string | null {
  if (!Number.isFinite(draft.start)) return "Pick when it started.";
  if (draft.start > now) return "That's in the future.";
  if (!Number.isFinite(draft.duration) || draft.duration < 0) return "The duration can't be negative.";
  if (draft.duration > MAX_DURATION) return "That's over four hours. Check the duration.";
  return null;
}

export function visits_of(file: LogFile, profile: string): Visit[] {
  return file.visits.filter((visit) => visit.profile === profile);
}

function start_of_day(at: number): number {
  const date = new Date(at);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function start_of_week(at: number): number {
  const date = new Date(at);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7)).getTime();
}

function start_of_month(at: number): number {
  const date = new Date(at);
  return new Date(date.getFullYear(), date.getMonth(), 1).getTime();
}

export interface Stats {
  today: number;
  week: number;
  month: number;
  total: number;
  average: number | null;
  /** Days in a row with a visit, counting back from today (or from yesterday while today has none yet). */
  streak: number;
  last: Visit | null;
}

export function stats_of(visits: Visit[], now: number): Stats {
  const day = start_of_day(now);
  const week = start_of_week(now);
  const month = start_of_month(now);
  const timed = visits.filter((visit) => visit.duration > 0);
  return {
    today: visits.filter((visit) => visit.start >= day && visit.start <= now).length,
    week: visits.filter((visit) => visit.start >= week && visit.start <= now).length,
    month: visits.filter((visit) => visit.start >= month && visit.start <= now).length,
    total: visits.length,
    average: timed.length ? timed.reduce((sum, visit) => sum + visit.duration, 0) / timed.length : null,
    streak: streak_of(visits, now),
    last: visits.reduce<Visit | null>((latest, visit) => (visit.start <= now && (!latest || visit.start > latest.start) ? visit : latest), null),
  };
}

export function streak_of(visits: Visit[], now: number): number {
  const days = new Set(visits.filter((visit) => visit.start <= now).map((visit) => day_key(new Date(visit.start))));
  const cursor = new Date(now);
  if (!days.has(day_key(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(day_key(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export interface DayCount {
  day: string;
  count: number;
}

export function per_day(visits: Visit[], now: number, days: number): DayCount[] {
  const counts = new Map<string, number>();
  for (const visit of visits) {
    const key = day_key(new Date(visit.start));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const today = new Date(now);
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1 - i));
    const key = day_key(date);
    return { day: key, count: counts.get(key) ?? 0 };
  });
}

export function per_hour(visits: Visit[]): number[] {
  const hours = Array.from({ length: 24 }, () => 0);
  for (const visit of visits) hours[new Date(visit.start).getHours()]++;
  return hours;
}

export function bristol_counts(visits: Visit[]): { types: number[]; unset: number } {
  const types = Array.from({ length: 7 }, () => 0);
  let unset = 0;
  for (const visit of visits) {
    if (visit.bristol === null) unset++;
    else types[visit.bristol - 1]++;
  }
  return { types, unset };
}

export function format_duration(ms: number): string {
  const total = Math.max(0, Math.round(ms / SECOND));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours) return `${hours} h ${pad2(minutes)} min`;
  if (minutes) return `${minutes} min ${pad2(seconds)} s`;
  return `${seconds} s`;
}

export function format_clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / SECOND));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours ? `${hours}:${pad2(minutes)}:${pad2(seconds)}` : `${minutes}:${pad2(seconds)}`;
}

export function format_ago(at: number, now: number): string {
  const days = Math.round((start_of_day(now) - start_of_day(at)) / DAY);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function clock_time(at: number): string {
  const date = new Date(at);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function to_datetime_local(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function from_datetime_local(value: string): number {
  return value ? new Date(value).getTime() : NaN;
}

export interface Tick {
  at: number;
  text: string;
}

export function day_ticks(days: DayCount[], every = 7): Tick[] {
  const ticks: Tick[] = [];
  for (let i = days.length - 1; i >= 0; i -= every) {
    const [year, month, date] = days[i].day.split("-").map(Number);
    const text = i === days.length - 1 ? "Today" : new Date(year, month - 1, date).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    ticks.unshift({ at: i, text });
  }
  return ticks;
}

export const HOUR_TICKS: Tick[] = [0, 6, 12, 18].map((hour) => ({ at: hour, text: `${pad2(hour)}:00` }));

export function day_title(day: string, count: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const label = new Date(year, month - 1, date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  return `${label}: ${count} ${count === 1 ? "visit" : "visits"}`;
}

/** Mean visits per day over the `window` days ending on each of the last `days` days, oldest first. */
export function rolling_per_day(visits: Visit[], now: number, days: number, window = 7): number[] {
  const counts = per_day(visits, now, days + window - 1).map((d) => d.count);
  return Array.from({ length: days }, (_, i) => counts.slice(i, i + window).reduce((sum, count) => sum + count, 0) / window);
}
