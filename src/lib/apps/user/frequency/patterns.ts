import { create_rng, type Rng } from "$lib/core/utils/random";

export const MIN_DAYS = 14;
export const MIN_GROUP = 5;
export const MIN_ENTRIES = 10;
/** Benjamini–Hochberg: of the patterns shown, at most about this share is chance. */
export const FALSE_SHARE = 0.1;
/** Minutes. An entry in the same minute counts as just before. */
export const BANDS = [
  { from: 0, to: 60 },
  { from: 60, to: 120 },
  { from: 120, to: 240 },
  { from: 240, to: 480 },
] as const;

const DAY_MS = 86_400_000;
const DAY_MINUTES = 1440;
/** Only the first hours of a day can have yesterday's entries in a band. */
const REACH = BANDS[BANDS.length - 1].to;
/** A test stops once this many shuffles look at least as strong: it's clearly chance, and more shuffles won't change that. */
const ENOUGH_CHANCE = 20;
const MIN_SHUFFLES = 1999;
const SHUFFLES_PER_TEST = 50;

export const PatternKind = { SAME_DAY: "same-day", NEXT_DAY: "next-day", HOURS: "hours" } as const;
export type PatternKind = (typeof PatternKind)[keyof typeof PatternKind];

export interface PatternThing {
  id: string;
  created: number;
}

export interface PatternEntry {
  thing: string;
  at: number;
}

export interface PatternInput {
  things: PatternThing[];
  entries: PatternEntry[];
  now: number;
}

interface Found {
  /** The thing that splits the days, or comes first. */
  a: string;
  b: string;
  p: number;
}

export interface DayPattern extends Found {
  kind: typeof PatternKind.SAME_DAY | typeof PatternKind.NEXT_DAY;
  /** The high days have A at least this many times. */
  at_least: number;
  high_average: number;
  high_days: number;
  other_average: number;
  other_days: number;
}

export interface HoursPattern extends Found {
  kind: typeof PatternKind.HOURS;
  /** Index into `BANDS`. */
  band: number;
  hits: number;
  entries: number;
  /** The hits shuffled days give on average. */
  expected: number;
}

export type Pattern = DayPattern | HoursPattern;

export interface PairStatus {
  a: string;
  b: string;
  tests: number;
  /** Days both were tracked. */
  days: number;
  /** At least this many more days before the first test of the two can run; 0 once one has. */
  need: number;
}

export interface PatternReport {
  /** The clearest first. */
  patterns: Pattern[];
  tests: number;
  /** Tracked days before today. */
  days: number;
  need: number;
  pairs: PairStatus[];
}

interface Series {
  id: string;
  /** Index of its first tracked day. */
  from: number;
  counts: number[];
  /** Minutes into the day of each entry, per tracked day. */
  clocks: number[][];
}

interface Calendar {
  /** Local calendar days as day numbers, ascending. */
  days: number[];
  series: Series[];
}

function day_number(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
}

function read_calendar({ things, entries, now }: PatternInput): Calendar {
  const today = day_number(new Date(now));
  const known = new Map(things.map((thing) => [thing.id, { first: day_number(new Date(thing.created)), logged: [] as { day: number; clock: number }[] }]));
  const tracked = new Set<number>();
  for (const entry of entries) {
    const thing = known.get(entry.thing);
    if (!thing) continue;
    const date = new Date(entry.at);
    const day = day_number(date);
    thing.first = Math.min(thing.first, day);
    if (day >= today) continue;
    tracked.add(day);
    thing.logged.push({ day, clock: date.getHours() * 60 + date.getMinutes() });
  }
  const days = [...tracked].sort((a, b) => a - b);
  const index = new Map(days.map((day, i) => [day, i]));
  const series = [...known].map(([id, { first, logged }]) => {
    const clocks: number[][] = days.map(() => []);
    for (const { day, clock } of logged) clocks[index.get(day)!].push(clock);
    const from = days.findIndex((day) => day >= first);
    return { id, from: from === -1 ? days.length : from, counts: clocks.map((list) => list.length), clocks };
  });
  return { days, series };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

interface DayTest {
  kind: DayPattern["kind"];
  a: string;
  b: string;
  x: number[];
  y: number[];
  at_least: number;
  high: number;
}

interface HoursTest {
  kind: typeof PatternKind.HOURS;
  a: Series;
  b: Series;
  from: number;
  entries: number;
}

type Test = DayTest | HoursTest;

function day_test(kind: DayTest["kind"], a: string, b: string, x: number[], y: number[]): DayTest {
  const usual = median(x);
  const days_with = (count: number) => x.filter((value) => value >= count).length;
  const more = Math.floor(usual) + 1;
  // A habit of most days, never twice, has no days above its median: there, a usual day is compared with one below it.
  const at_least = usual > 0 && days_with(more) < MIN_GROUP ? Math.ceil(usual) : more;
  return { kind, a, b, x, y, at_least, high: days_with(at_least) };
}

/** How many more days the test needs at least: enough of them, and enough in each of the two groups. */
function need_of({ x, high }: DayTest): number {
  return Math.max(0, MIN_DAYS - x.length, MIN_GROUP - high, MIN_GROUP - (x.length - high));
}

const smaller_group = (test: DayTest) => Math.min(test.high, test.x.length - test.high);
/** An outcome that never changes can't differ between two groups of days. */
const varies = (values: number[]) => values.some((value) => value !== values[0]);

/** Two-sided: how often shuffled days split B's counts at least as far apart as A's high days do. */
function day_chance({ x, y, at_least }: DayTest, rng: Rng, shuffles: number): number {
  const n = x.length;
  const total = y.reduce((sum, count) => sum + count, 0);
  let high = 0;
  let in_high = 0;
  for (let i = 0; i < n; i++) {
    if (x[i] < at_least) continue;
    high++;
    in_high += y[i];
  }
  // With both group sizes fixed, the difference of the averages grows with the distance of one group's sum from its
  // expected value. Kept in whole numbers, so ties are exact; drawing the smaller group is the same test, faster.
  const draws = Math.min(high, n - high);
  const observed = Math.abs(in_high * n - high * total);
  const pool = [...y];
  return chance(shuffles, () => {
    let sum = 0;
    for (let i = 0; i < draws; i++) {
      const j = i + Math.floor(rng() * (n - i));
      const drawn = pool[j];
      pool[j] = pool[i];
      pool[i] = drawn;
      sum += drawn;
    }
    return Math.abs(sum * n - draws * total) >= observed;
  });
}

/** Sequential permutation p-value (Besag and Clifford): valid wherever it stops. */
function chance(shuffles: number, as_strong: () => boolean): number {
  let strong = 0;
  for (let done = 1; done <= shuffles; done++) {
    if (as_strong() && ++strong === ENOUGH_CHANCE) return strong / done;
  }
  return (strong + 1) / (shuffles + 1);
}

/** Per tracked day of A and minute after that day's midnight, the bands (as bits) with an entry of A in them. */
interface Reach {
  same_day: Uint8Array;
  day_after: Uint8Array;
}

function reach_of({ clocks }: Series): Reach {
  const same_day = new Uint8Array(clocks.length * DAY_MINUTES);
  const day_after = new Uint8Array(clocks.length * REACH);
  clocks.forEach((list, day) => {
    for (const clock of list) {
      BANDS.forEach(({ from, to }, band) => {
        for (let minute = clock + from; minute < clock + to; minute++) {
          if (minute < DAY_MINUTES) same_day[day * DAY_MINUTES + minute] |= 1 << band;
          else day_after[day * REACH + minute - DAY_MINUTES] |= 1 << band;
        }
      });
    }
  });
  return { same_day, day_after };
}

/**
 * B's entries stay put while whole days of A trade places, clock times kept. The strength is the best band's hits
 * above what shuffles give on average, in the data and in every shuffle alike.
 */
function hours_chance({ a, b, from }: HoursTest, days: number[], reach: Reach, rng: Rng, shuffles: number) {
  const n = days.length - from;
  const at_day: number[] = [];
  const at_clock: number[] = [];
  const after_tracked: boolean[] = [];
  for (let day = 0; day < n; day++) {
    for (const clock of b.clocks[from + day]) {
      at_day.push(day);
      at_clock.push(clock);
      after_tracked.push(clock < REACH && day > 0 && days[from + day] - days[from + day - 1] === 1);
    }
  }
  const entries = at_day.length;
  const expected = BANDS.map(() => 0);
  const order = Int32Array.from({ length: n }, (_, i) => from + i);
  const same_bits = (day: number, clock: number) => reach.same_day[day * DAY_MINUTES + clock];
  const after_bits = (day: number, clock: number) => reach.day_after[day * REACH + clock];

  const cached = new Map<number, number[]>();
  for (let i = 0; i < entries; i++) {
    const key = at_clock[i] * 2 + (after_tracked[i] ? 1 : 0);
    let odds = cached.get(key);
    if (!odds) cached.set(key, (odds = band_odds(at_clock[i], after_tracked[i])));
    for (let band = 0; band < expected.length; band++) expected[band] += odds[band];
  }

  /** The exact chance that a random order of A's days puts an entry in each band before this clock time. */
  function band_odds(clock: number, two_days: boolean): number[] {
    return BANDS.map((_, band) => {
      let same = 0;
      let after = 0;
      let both = 0;
      for (let day = from; day < days.length; day++) {
        const hit = (same_bits(day, clock) >> band) & 1;
        const hit_after = two_days ? (after_bits(day, clock) >> band) & 1 : 0;
        same += hit;
        after += hit_after;
        both += hit & hit_after;
      }
      if (!two_days) return same / n;
      return 1 - ((n - same) * (n - after) - (n - same - after + both)) / (n * (n - 1));
    });
  }

  const seen = new Int32Array(1 << BANDS.length);
  const hits = BANDS.map(() => 0);
  function count_hits() {
    seen.fill(0);
    for (let i = 0; i < entries; i++) {
      let bits = same_bits(order[at_day[i]], at_clock[i]);
      if (after_tracked[i]) bits |= after_bits(order[at_day[i] - 1], at_clock[i]);
      seen[bits]++;
    }
    hits.fill(0);
    for (let bits = 1; bits < seen.length; bits++) {
      if (seen[bits]) for (let band = 0; band < hits.length; band++) if ((bits >> band) & 1) hits[band] += seen[bits];
    }
  }
  function best_band(): number {
    let best = 0;
    for (let band = 1; band < hits.length; band++) if (hits[band] - expected[band] > hits[best] - expected[best]) best = band;
    return best;
  }

  count_hits();
  const band = best_band();
  const found = { band, hits: hits[band], entries, expected: expected[band] };
  // Sums of fractions: without the slack, an equal shuffle could miss by a rounding error and count as weaker.
  const observed = found.hits - found.expected - 1e-6;
  const p = chance(shuffles, () => {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const day = order[i];
      order[i] = order[j];
      order[j] = day;
    }
    count_hits();
    const best = best_band();
    return hits[best] - expected[best] >= observed;
  });
  return { a: a.id, b: b.id, p, ...found };
}

/** The same test always shuffles the same way, so the same log gives the same patterns. */
function seed_of(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

function plan_tests({ days, series }: Calendar) {
  const tests: Test[] = [];
  const pairs: PairStatus[] = [];
  let need = Infinity;
  const totals = days.map((_, day) => series.reduce((sum, { counts }) => sum + counts[day], 0));

  // Returns what the test still needs, and plans it once that's nothing.
  function plan_day(test: DayTest): number {
    const missing = need_of(test);
    need = Math.min(need, missing);
    if (!missing && varies(test.y)) tests.push(test);
    return missing;
  }
  function plan_next(a: Series, b: Series): number {
    const x: number[] = [];
    const y: number[] = [];
    for (let day = Math.max(a.from, b.from); day + 1 < days.length; day++) {
      if (days[day + 1] - days[day] !== 1) continue;
      x.push(a.counts[day]);
      y.push(b.counts[day + 1]);
    }
    return plan_day(day_test(PatternKind.NEXT_DAY, a.id, b.id, x, y));
  }
  // A day with only B logged is tracked because of B alone. Keeping it would make every other thing look like it
  // drives B away: a day without them is then always a day with B.
  function same_day(a: Series, b: Series): DayTest {
    const x: number[] = [];
    const y: number[] = [];
    for (let day = Math.max(a.from, b.from); day < days.length; day++) {
      if (totals[day] === b.counts[day]) continue;
      x.push(a.counts[day]);
      y.push(b.counts[day]);
    }
    return day_test(PatternKind.SAME_DAY, a.id, b.id, x, y);
  }
  function plan_hours(a: Series, b: Series) {
    const from = Math.max(a.from, b.from);
    const sum = (counts: number[]) => counts.slice(from).reduce((total, count) => total + count, 0);
    const entries = sum(b.counts);
    if (days.length - from < MIN_DAYS || entries < MIN_ENTRIES || !sum(a.counts)) return;
    tests.push({ kind: PatternKind.HOURS, a, b, from, entries });
  }

  series.forEach((a, i) => {
    plan_next(a, a);
    for (const b of series.slice(i + 1)) {
      const before = tests.length;
      const from = Math.max(a.from, b.from);
      // Same day has no direction, so the thing that splits the days most evenly is the one that splits them.
      const split_a = same_day(a, b);
      const split_b = same_day(b, a);
      const missing = Math.min(plan_day(smaller_group(split_b) > smaller_group(split_a) ? split_b : split_a), plan_next(a, b), plan_next(b, a));
      plan_hours(a, b);
      plan_hours(b, a);
      const planned = tests.length - before;
      pairs.push({ a: a.id, b: b.id, tests: planned, days: days.length - from, need: planned ? 0 : missing });
    }
  });
  return { tests, pairs, need: tests.length || need === Infinity ? 0 : need };
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** ADR-105. Slow with many things and days (tens to hundreds of ms): the app runs it in a worker. */
export function find_patterns(input: PatternInput): PatternReport {
  const calendar = read_calendar(input);
  const { tests, pairs, need } = plan_tests(calendar);
  // Enough shuffles for a single clear link to pass alone among all the tests.
  const shuffles = Math.max(MIN_SHUFFLES, SHUFFLES_PER_TEST * tests.length);
  const reaches = new Map<Series, Reach>();

  const results = tests.map((test): Pattern => {
    if (test.kind === PatternKind.HOURS) {
      let reach = reaches.get(test.a);
      if (!reach) reaches.set(test.a, (reach = reach_of(test.a)));
      const rng = create_rng(seed_of(`${test.kind}:${test.a.id}:${test.b.id}`));
      return { kind: test.kind, ...hours_chance(test, calendar.days, reach, rng, shuffles) };
    }
    const { kind, a, b, x, y, at_least, high } = test;
    return {
      kind,
      a,
      b,
      at_least,
      p: day_chance(test, create_rng(seed_of(`${kind}:${a}:${b}`)), shuffles),
      high_average: average(y.filter((_, i) => x[i] >= at_least)),
      high_days: high,
      other_average: average(y.filter((_, i) => x[i] < at_least)),
      other_days: x.length - high,
    };
  });

  results.sort((one, other) => one.p - other.p);
  let passed = results.length;
  while (passed > 0 && results[passed - 1].p > (FALSE_SHARE * passed) / results.length) passed--;
  return { patterns: results.slice(0, passed), tests: tests.length, days: calendar.days.length, need, pairs };
}
