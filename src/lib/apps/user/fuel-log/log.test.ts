import { describe, expect, test } from "vitest";
import {
  add_car,
  add_fill,
  consumption_by_month_of_year,
  consumption_per_month,
  draft_of,
  EMPTY_FILE,
  fills_of,
  FuelFileSchema,
  intervals_of,
  mark_checked,
  mark_missed,
  missed_hints,
  parse_decimal,
  PriceKind,
  read_draft,
  remove_fill,
  restarts_of,
  spend_per_month,
  stats_of,
  update_fill,
  type FillValues,
} from "./log";

const day = (n: number) => new Date(2031, 2, n, 12).getTime();
const fill = (n: number, odometer: number, litres: number, extra: Partial<FillValues> = {}): FillValues => ({
  at: day(n),
  odometer,
  litres,
  full: true,
  missed: false,
  price: { kind: PriceKind.PER_LITRE, amount: 2 },
  station: "",
  ...extra,
});

const with_car = add_car(EMPTY_FILE, " Golf ", "golf");
const build = (fills: FillValues[]) => fills.reduce((file, values, i) => add_fill(file, "golf", values, `f${i}`), with_car);

describe("consumption", () => {
  test("the first full fill only sets the baseline, and fills before it count toward nothing", () => {
    const file = build([fill(1, 900, 10, { full: false }), fill(2, 1000, 40), fill(9, 1500, 30)]);
    const intervals = intervals_of(fills_of(file, "golf"));
    expect(intervals).toHaveLength(1);
    expect(intervals[0]).toMatchObject({ km: 500, litres: 30, l_per_100: 6, cost: 60 });
  });

  test("partial fills carry their litres to the next full fill", () => {
    const file = build([fill(1, 1000, 40), fill(4, 1200, 10, { full: false }), fill(9, 1600, 26)]);
    const fills = fills_of(file, "golf");
    expect(intervals_of(fills).map((i) => i.l_per_100)).toEqual([6]);
    expect(stats_of(fills)).toMatchObject({ average: 6, km: 600, litres: 76, spent: 152, cost_per_100: 12, pending: 0 });
  });

  test("an unpriced fill leaves its interval out of the cost per 100 km", () => {
    const file = build([fill(1, 1000, 40), fill(5, 1500, 30, { price: null }), fill(9, 2000, 40)]);
    const stats = stats_of(fills_of(file, "golf"));
    expect(stats.average).toBeCloseTo(7);
    expect(stats.cost_per_100).toBe(16);
  });

  test("a fill edited to an earlier date re-sorts, and the intervals follow", () => {
    let file = build([fill(1, 1000, 40), fill(5, 1500, 30), fill(9, 2000, 40)]);
    file = update_fill(file, "f2", fill(3, 1200, 12, { full: false }));
    expect(fills_of(file, "golf").map((f) => f.id)).toEqual(["f0", "f2", "f1"]);
    expect(intervals_of(fills_of(file, "golf"))).toMatchObject([{ km: 500, litres: 42 }]);
  });

  test("deleting a full fill in the middle merges its two intervals", () => {
    const file = remove_fill(build([fill(1, 1000, 40), fill(5, 1500, 30), fill(9, 2000, 40)]), "f1");
    expect(intervals_of(fills_of(file, "golf"))).toMatchObject([{ km: 1000, litres: 40, l_per_100: 4 }]);
  });

  test("the average weights by distance, the recent one takes the last three intervals", () => {
    const file = build([fill(1, 0, 40), fill(2, 100, 10), fill(3, 1100, 50), fill(4, 1200, 5), fill(5, 1300, 5), fill(6, 1400, 5)]);
    const stats = stats_of(fills_of(file, "golf"));
    expect(stats.average).toBeCloseTo((75 / 1400) * 100);
    expect(stats.recent).toBe(5);
    expect(stats.last).toBe(5);
  });
});

describe("the form", () => {
  test("reads comma or dot decimals and odometer thousands", () => {
    expect(parse_decimal("45,3")).toBe(45.3);
    expect(parse_decimal("1.659")).toBe(1.659);
    expect(parse_decimal("123.456", true)).toBe(123456);
    expect(parse_decimal("1 234,5", true)).toBe(1234.5);
    expect(parse_decimal("abc")).toBeNull();
  });

  test("an edited fill keeps its odometer reading when saved unchanged", () => {
    for (const odometer of [1234.567, 123.456, 45210, 98765.4]) {
      const fills = fills_of(build([fill(1, odometer, 40)]), "golf");
      expect(read_draft(draft_of(fills[0], "EUR"), fills, "EUR", fills[0].id)).toMatchObject({ values: { odometer } });
    }
  });

  test("rejects a reading below the fill before or above the fill after", () => {
    const fills = fills_of(build([fill(1, 1000, 40), fill(9, 2000, 40)]), "golf");
    const draft = { at: day(5), odometer: "900", litres: "30", full: true, price_kind: PriceKind.TOTAL, price: "", station: "", missed: false };
    expect(read_draft(draft, fills, "EUR")).toHaveProperty("error");
    expect(read_draft({ ...draft, odometer: "2100" }, fills, "EUR")).toHaveProperty("error");
    expect(read_draft({ ...draft, odometer: "1500", price: "60,50" }, fills, "EUR")).toMatchObject({
      values: { odometer: 1500, litres: 30, price: { kind: PriceKind.TOTAL, amount: 60.5 } },
    });
  });
});

test("spend per month ends on the current month", () => {
  const file = build([fill(1, 1000, 40), fill(9, 1500, 30)]);
  const months = spend_per_month(fills_of(file, "golf"), new Date(2031, 3, 15).getTime(), 3);
  expect(months).toEqual([
    { month: "2031-02", spent: 0 },
    { month: "2031-03", spent: 140 },
    { month: "2031-04", spent: 0 },
  ]);
});

describe("missed fill-ups", () => {
  test("the interval a missed fill closes is a gap: out of the averages, its km still counted", () => {
    const file = build([fill(1, 1000, 40), fill(5, 1500, 30), fill(9, 2500, 30, { missed: true }), fill(12, 3000, 40)]);
    const fills = fills_of(file, "golf");
    const intervals = intervals_of(fills);
    expect(intervals).toMatchObject([
      { km: 500, l_per_100: 6, after_gap: false },
      { km: 500, l_per_100: 8, after_gap: true },
    ]);
    const stats = stats_of(fills, intervals);
    expect(stats.average).toBeCloseTo(7);
    expect(stats).toMatchObject({ km: 2000, spent: 280 });
  });

  test("a missed partial fill drops the litres carried before it, and the next full fill is the baseline", () => {
    const file = build([fill(1, 1000, 40), fill(3, 1200, 10, { full: false }), fill(5, 1400, 10, { full: false, missed: true }), fill(7, 1900, 30), fill(9, 2400, 35)]);
    expect(intervals_of(fills_of(file, "golf"))).toMatchObject([{ from_odometer: 1900, km: 500, litres: 35 }]);
    expect(restarts_of(fills_of(file, "golf"))).toEqual(new Set(["f3"]));
  });

  test("an interval under 60 % of the others is flagged once there are three, and one tap marks it", () => {
    const short = build([fill(1, 0, 40), fill(2, 500, 30), fill(3, 1000, 15)]);
    expect(missed_hints(intervals_of(fills_of(short, "golf")))).toEqual(new Set());
    const file = build([fill(1, 0, 40), fill(2, 500, 30), fill(3, 1000, 30), fill(4, 1500, 17)]);
    expect([...missed_hints(intervals_of(fills_of(file, "golf")))]).toEqual(["f3"]);
    expect(missed_hints(intervals_of(fills_of(build([fill(1, 0, 40), fill(2, 500, 30), fill(3, 1000, 30), fill(4, 1500, 19)]), "golf")))).toEqual(new Set());
    expect(intervals_of(fills_of(mark_missed(file, "f3"), "golf"))).toHaveLength(2);
  });

  test("'No, it's right' keeps the reading counted and the hint away, even after an edit", () => {
    const file = build([fill(1, 0, 40), fill(2, 500, 30), fill(3, 1000, 30), fill(4, 1500, 17)]);
    const edited = update_fill(mark_checked(file, "f3"), "f3", fill(4, 1500, 16));
    const intervals = intervals_of(fills_of(edited, "golf"));
    expect(missed_hints(intervals)).toEqual(new Set());
    expect(intervals).toHaveLength(3);
  });

  test("a file from before still loads: no missed flag, the car's start reading dropped", () => {
    const old = { version: 1, currency: "EUR", cars: [{ id: "golf", name: "Golf", start: 500 }], fills: [{ ...fill(1, 1000, 40), missed: undefined, id: "f0", car: "golf" }] };
    const file = FuelFileSchema.parse(JSON.parse(JSON.stringify(old)));
    expect(file.cars).toEqual([{ id: "golf", name: "Golf" }]);
    expect(file.fills[0].missed).toBe(false);
  });
});

describe("month trends", () => {
  const month = (y: number, m: number) => new Date(y, m, 10).getTime();

  test("each month weighs its tanks by distance, in the month of the closing fill", () => {
    const file = build([
      fill(1, 0, 40, { at: month(2031, 0) }),
      fill(2, 100, 10, { at: month(2031, 1) }),
      fill(3, 1100, 50, { at: month(2031, 1) }),
      fill(4, 1600, 40, { at: month(2031, 3) }),
    ]);
    const months = consumption_per_month(intervals_of(fills_of(file, "golf")), month(2031, 3), 4);
    expect(months.map((m) => m.l_per_100)).toEqual([null, (60 / 1100) * 100, null, 8]);
  });

  test("month of year joins the same month across years, only past 12 months", () => {
    const fills = [fill(1, 0, 40, { at: month(2030, 0) }), fill(2, 500, 30, { at: month(2030, 1) }), fill(3, 1000, 40, { at: month(2031, 1) })];
    expect(consumption_by_month_of_year(intervals_of(fills_of(build(fills.slice(0, 2)), "golf")))).toBeNull();
    const by_month = consumption_by_month_of_year(intervals_of(fills_of(build(fills), "golf")));
    expect(by_month?.[1]).toBeCloseTo(7);
    expect(by_month?.[0]).toBeNull();
  });
});
