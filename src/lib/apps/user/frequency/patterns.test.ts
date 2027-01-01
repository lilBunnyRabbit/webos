import { describe, expect, test } from "vitest";
import { create_rng, type Rng } from "$lib/core/utils/random";
import { BANDS, find_patterns, MIN_DAYS, PatternKind, type PatternEntry } from "./patterns";

const START = new Date(2031, 0, 1);
const at = (day: number, minutes: number) => new Date(START.getFullYear(), START.getMonth(), START.getDate() + day, 0, minutes).getTime();
const between = (rng: Rng, from: number, to: number) => from + Math.floor(rng() * (to - from));

type Clocks = number[];

/** One list of clock times (minutes) per thing per day; `now` is the evening of the day after the last one. */
function log(days: number, day: (index: number) => Record<string, Clocks>) {
  const entries: PatternEntry[] = [];
  for (let i = 0; i < days; i++) for (const [thing, clocks] of Object.entries(day(i))) for (const clock of clocks) entries.push({ thing, at: at(i, clock) });
  const ids = [...new Set(entries.map((entry) => entry.thing))];
  return { things: ids.map((id) => ({ id, created: at(0, 0) })), entries, now: at(days, 1200) };
}

const some = (rng: Rng, most: number): Clocks => Array.from({ length: between(rng, 0, most + 1) }, () => between(rng, 480, 1320));

test("finds a planted link in the hours after, and says which band", () => {
  const rng = create_rng(5);
  const report = find_patterns(
    log(60, () => {
      const coffee = some(rng, 2);
      const headache = coffee.filter(() => rng() < 0.6).map((clock) => clock + between(rng, 125, 235)).filter((clock) => clock < 1440);
      return { coffee, headache: rng() < 0.1 ? [...headache, between(rng, 480, 1320)] : headache, water: some(rng, 3) };
    })
  );
  const strongest = report.patterns[0];
  expect(strongest).toMatchObject({ kind: PatternKind.HOURS, a: "coffee", b: "headache" });
  expect(strongest.kind === PatternKind.HOURS && BANDS[strongest.band]).toEqual({ from: 120, to: 240 });
});

test("finds a planted next-day link, with the averages behind it", () => {
  const rng = create_rng(8);
  let late = false;
  const report = find_patterns(
    log(80, () => {
      const nap = late && rng() < 0.85 ? [900] : [];
      late = rng() < 0.3;
      return { screen: late ? [1380] : [], nap, water: some(rng, 3) };
    })
  );
  const next = report.patterns.find((pattern) => pattern.kind === PatternKind.NEXT_DAY && pattern.a === "screen");
  expect(next).toMatchObject({ b: "nap", at_least: 1, other_average: 0 });
  expect(next?.kind === PatternKind.NEXT_DAY && next.high_average).toBeGreaterThan(0.6);
});

test("a habit of most days, never twice, splits days into did and didn't", () => {
  const rng = create_rng(4);
  let ran = true;
  const report = find_patterns(
    log(90, () => {
      const sore = !ran && rng() < 0.85 ? [900] : [];
      ran = rng() < 0.7;
      return { run: ran ? [420] : [], sore, water: some(rng, 3) };
    })
  );
  const next = report.patterns.find((pattern) => pattern.kind === PatternKind.NEXT_DAY && pattern.a === "run" && pattern.b === "sore");
  expect(next).toMatchObject({ at_least: 1, high_average: 0 });
});

test("pure noise stays quiet", () => {
  const rng = create_rng(1);
  const report = find_patterns(log(120, () => ({ a: some(rng, 2), b: some(rng, 3), c: some(rng, 1), d: some(rng, 4) })));
  expect(report.tests).toBeGreaterThan(20);
  expect(report.patterns).toEqual([]);
});

test("two rare things stay quiet: a day without one always has the other, as empty days are left out", () => {
  const rng = create_rng(2);
  const report = find_patterns(log(60, () => ({ a: rng() < 0.4 ? [600] : [], b: rng() < 0.4 ? [900] : [] })));
  expect(report.patterns).toEqual([]);
});

test("a fixed daily routine isn't an hours link", () => {
  const rng = create_rng(3);
  const report = find_patterns(
    log(90, () => ({ coffee: [between(rng, 470, 490)], headache: [between(rng, 710, 730)], lunch: [750], tea: [930] }))
  );
  expect(report.tests).toBeGreaterThan(0);
  expect(report.patterns).toEqual([]);
});

describe("days", () => {
  const every_other = (days: number) => log(days, (i) => ({ a: i % 2 ? [] : [600], b: i % 3 ? [] : [700], rest: [800] }));

  test("too few tracked days: nothing is tested, and it says how many more", () => {
    const report = find_patterns(every_other(9));
    expect(report).toMatchObject({ patterns: [], tests: 0, days: 9, need: MIN_DAYS - 9 });
    expect(report.pairs.find((pair) => pair.a === "a" && pair.b === "b")).toEqual({ a: "a", b: "b", tests: 0, days: 9, need: MIN_DAYS - 9 });
  });

  test("a day with no logs at all is left out; today and the days before a thing existed too", () => {
    const input = every_other(20);
    input.entries = input.entries.filter((entry) => entry.at < at(4, 0) || entry.at >= at(6, 0));
    input.entries.push({ thing: "a", at: at(20, 60) }, { thing: "late", at: at(12, 60) });
    input.things.push({ id: "late", created: at(15, 0) });
    const report = find_patterns(input);
    expect(report.days).toBe(18);
    expect(report.pairs.find((pair) => pair.b === "late")).toMatchObject({ days: 8, tests: 0, need: 6 });
  });

  test("the same log gives the same answer", () => {
    expect(find_patterns(every_other(40))).toEqual(find_patterns(every_other(40)));
  });
});
