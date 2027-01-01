import { describe, expect, test } from "vitest";
import { add_thing, EMPTY_FILE, entries_by_thing, entry_error, history_of, per_day, per_hour, remove_entry, remove_thing, save_entry, stats_of, tracked_days, update_thing } from "./log";

const at = (day: number, hour: number, minute = 0) => new Date(2031, 2, day, hour, minute).getTime();
const draft = (name: string) => ({ name, emoji: "", color: "primary" as const });
const entry = (id: string, thing: string, time: number, note = "") => ({ id, thing, at: time, note });

const base = add_thing(add_thing(EMPTY_FILE, draft(" Coffee "), "coffee", at(1, 9)), draft("Headache"), "headache", at(3, 9));
const logged = [
  entry("c2", "coffee", at(4, 8)),
  entry("c1", "coffee", at(1, 10), " big one "),
  entry("c3", "coffee", at(4, 15)),
  entry("h1", "headache", at(4, 18)),
  entry("h2", "headache", at(6, 7)),
  entry("c4", "coffee", at(7, 8)),
].reduce(save_entry, base);

test("entries stay in time order with trimmed notes, whatever order they're added in", () => {
  expect(logged.entries.map((each) => each.id)).toEqual(["c1", "c2", "c3", "h1", "h2", "c4"]);
  expect(logged.entries[0].note).toBe("big one");
  expect(logged.things[0]).toMatchObject({ name: "Coffee", emoji: "✅" });
});

describe("another window changed the log meanwhile", () => {
  test("an entry of a deleted thing is refused, the rest stays", () => {
    const without = remove_thing(logged, "coffee");
    expect(without.entries.map((each) => each.id)).toEqual(["h1", "h2"]);
    expect(save_entry(without, entry("c5", "coffee", at(7, 9)))).toBe(without);
    expect(update_thing(without, "coffee", draft("Tea"))).toEqual(without);
  });

  test("an edit of a deleted entry is saved again, and an edit never doubles one", () => {
    const edited = entry("c2", "coffee", at(5, 8), "moved");
    expect(save_entry(logged, edited).entries.map((each) => each.id)).toEqual(["c1", "c3", "h1", "c2", "h2", "c4"]);
    expect(save_entry(remove_entry(logged, "c2"), edited)).toEqual(save_entry(logged, edited));
  });
});

test("the average counts tracked days from the thing's first, without today", () => {
  const by_thing = entries_by_thing(logged);
  const tracked = tracked_days(by_thing);
  expect(tracked).toEqual(["2031-03-01", "2031-03-04", "2031-03-06", "2031-03-07"]);
  const now = at(7, 20);
  // 1, 2 and 0 on the 1st, 4th and 6th; the headache exists from the 3rd.
  expect(stats_of(logged.things[0], by_thing.get("coffee")!, tracked, now)).toMatchObject({ today: 1, total: 4, average: 1, days: 3 });
  expect(stats_of(logged.things[1], by_thing.get("headache")!, tracked, now)).toMatchObject({ today: 0, average: 1, days: 2 });
});

test("per day, per hour and the history by day", () => {
  const coffee = entries_by_thing(logged).get("coffee")!;
  expect(per_day(coffee, at(7, 20), 4).map((day) => day.count)).toEqual([2, 0, 0, 1]);
  expect(per_hour(coffee)[8]).toBe(2);
  expect(history_of(coffee, 3).map(({ day, entries }) => [day, entries.map((each) => each.id)])).toEqual([
    ["2031-03-07", ["c4"]],
    ["2031-03-04", ["c3", "c2"]],
  ]);
});

test("entry_error refuses the future and an empty time", () => {
  expect(entry_error({ at: at(1, 7), note: "" }, at(1, 8))).toBeNull();
  expect(entry_error({ at: at(1, 9), note: "" }, at(1, 8))).toMatch(/future/);
  expect(entry_error({ at: NaN, note: "" }, at(1, 8))).toMatch(/Pick/);
});
