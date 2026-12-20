import { describe, expect, test } from "vitest";
import {
  add_profile,
  add_visit,
  bristol_counts,
  EMPTY_FILE,
  finish_timer,
  format_clock,
  format_duration,
  next_color,
  per_day,
  per_hour,
  remove_profile,
  rolling_per_day,
  start_timer,
  stats_of,
  stop_timer,
  update_visit,
  visit_error,
  type VisitDraft,
} from "./log";

const at = (day: number, hour: number, minute = 0) => new Date(2031, 2, day, hour, minute).getTime();
const draft = (start: number, minutes: number, extra: Partial<VisitDraft> = {}): VisitDraft => ({
  start,
  duration: minutes * 60_000,
  bristol: null,
  rating: null,
  location: null,
  note: "",
  ...extra,
});

const with_profile = add_profile(EMPTY_FILE, { name: " Ana ", emoji: "", color: "primary" }, "ana");

describe("profiles", () => {
  test("trims the name, falls back to an emoji and picks a free colour next", () => {
    expect(with_profile.profiles[0]).toEqual({ id: "ana", name: "Ana", emoji: "🙂", color: "primary" });
    expect(next_color(with_profile.profiles)).toBe("secondary");
  });

  test("deleting a profile drops its visits and timer", () => {
    let file = add_visit(start_timer(with_profile, "ana", at(1, 8)), "ana", draft(at(1, 7), 5), "v1");
    file = remove_profile(file, "ana");
    expect(file).toEqual(EMPTY_FILE);
  });
});

describe("timer", () => {
  test("Stop saves the running time as a visit, in start order", () => {
    let file = add_visit(with_profile, "ana", draft(at(1, 9), 3), "late");
    file = start_timer(file, "ana", at(1, 7));
    expect(start_timer(file, "ana", at(1, 8)).running).toEqual([{ profile: "ana", start: at(1, 7) }]);
    const { file: stopped, visit } = stop_timer(file, "ana", at(1, 7, 4), "early");
    expect(visit?.duration).toBe(4 * 60_000);
    expect(stopped.running).toEqual([]);
    expect(stopped.visits.map((v) => v.id)).toEqual(["early", "late"]);
    expect(stop_timer(stopped, "ana", at(1, 8), "x").visit).toBeNull();
  });

  test("a timer only starts, and a visit is only added, for a profile that exists", () => {
    expect(start_timer(EMPTY_FILE, "ghost", at(1, 7))).toBe(EMPTY_FILE);
    expect(add_visit(EMPTY_FILE, "ghost", draft(at(1, 7), 3), "v")).toBe(EMPTY_FILE);
  });

  test("a timer left over four hours isn't saved by Stop; finishing it stores the given duration and ends it", () => {
    const file = start_timer(with_profile, "ana", at(1, 7));
    expect(stop_timer(file, "ana", at(1, 11, 1), "x")).toEqual({ file, visit: null });
    const done = finish_timer(file, "ana", draft(at(1, 7), 6), "v");
    expect(done.running).toEqual([]);
    expect(done.visits).toMatchObject([{ id: "v", start: at(1, 7), duration: 6 * 60_000 }]);
  });
});

test("editing a visit keeps its profile and re-sorts it", () => {
  let file = add_visit(with_profile, "ana", draft(at(1, 7), 3), "a");
  file = add_visit(file, "ana", draft(at(2, 7), 3), "b");
  file = update_visit(file, "a", draft(at(3, 7), 6, { bristol: 4, note: " ok " }));
  expect(file.visits.map((v) => v.id)).toEqual(["b", "a"]);
  expect(file.visits[1]).toMatchObject({ profile: "ana", bristol: 4, note: "ok", duration: 6 * 60_000 });
});

test("visit_error accepts a draft with no details and refuses the future", () => {
  expect(visit_error(draft(at(1, 7), 0), at(1, 8))).toBeNull();
  expect(visit_error(draft(at(1, 9), 3), at(1, 8))).toMatch(/future/);
  expect(visit_error(draft(NaN, 3), at(1, 8))).toMatch(/started/);
});

describe("stats", () => {
  const visits = [draft(at(9, 23), 2), draft(at(10, 7), 4, { bristol: 4 }), draft(at(11, 7), 6, { bristol: 4 }), draft(at(11, 13), 0, { bristol: 1 })].map(
    (d, i) => ({ id: String(i), profile: "ana", ...d })
  );

  test("counts, average over timed visits, streak and last visit", () => {
    const stats = stats_of(visits, at(11, 20));
    expect(stats).toMatchObject({ today: 2, total: 4, streak: 3, average: 4 * 60_000 });
    expect(stats.last?.id).toBe("3");
    expect(stats_of(visits, at(12, 6)).streak).toBe(3);
    expect(stats_of(visits, at(13, 6)).streak).toBe(0);
  });

  test("per day, per hour and Bristol buckets", () => {
    expect(per_day(visits, at(11, 20), 3)).toEqual([
      { day: "2031-03-09", count: 1 },
      { day: "2031-03-10", count: 1 },
      { day: "2031-03-11", count: 2 },
    ]);
    expect(per_hour(visits)[7]).toBe(2);
    expect(bristol_counts(visits)).toEqual({ types: [1, 0, 0, 2, 0, 0, 0], unset: 1 });
  });
});

test("durations read naturally", () => {
  expect(format_duration(45_000)).toBe("45 s");
  expect(format_duration(245_000)).toBe("4 min 05 s");
  expect(format_duration(3_720_000)).toBe("1 h 02 min");
  expect(format_clock(245_000)).toBe("4:05");
  expect(format_clock(3_729_000)).toBe("1:02:09");
});

test("rolling_per_day averages the 7 days up to each day", () => {
  const visits = [{ id: "a", profile: "p", ...draft(at(4, 7), 1) }];
  expect(rolling_per_day(visits, at(11, 20), 7)).toEqual([1, 1, 1, 1, 1, 1, 0].map((n) => n / 7));
});
