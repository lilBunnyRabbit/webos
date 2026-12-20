import { describe, expect, test } from "vitest";
import {
  Direction,
  EMPTY_FILE,
  LedgerFileSchema,
  Standing,
  add_entry,
  add_person,
  balances_of,
  ledger_rows,
  parse_amount,
  remove_person,
  settle_up,
  summarize,
  totals_of,
  type Entry,
  type LedgerFile,
} from "./ledger";

let next = 0;
function entry(person: string, amount: number, direction: Direction, overrides: Partial<Entry> = {}): Entry {
  next++;
  return { id: `e${next}`, person, date: "2026-12-01", amount, currency: "EUR", direction, purpose: "", note: "", created_at: next, ...overrides };
}

function ledger(...entries: Entry[]): LedgerFile {
  let file = add_person(add_person(add_person(EMPTY_FILE, "Ana", "ana", 0), "Bor", "bor", 0), "Cene", "cene", 0);
  for (const item of entries) file = add_entry(file, item);
  return file;
}

describe("parse_amount", () => {
  test.each([
    ["12", 12],
    ["12,5", 12.5],
    ["12.50", 12.5],
    ["1 234,50", 1234.5],
    ["1.234,50", 1234.5],
    ["1,234.50", 1234.5],
    ["0.004", null],
    ["0", null],
    ["-3", null],
    ["1,2,3", null],
    ["abc", null],
  ])("%s → %s", (text, amount) => expect(parse_amount(text, "EUR")).toBe(amount));

  test("rounds to the currency's precision", () => {
    expect(parse_amount("10.126", "EUR")).toBe(10.13);
    expect(parse_amount("1500.4", "JPY")).toBe(1500);
  });
});

describe("balances", () => {
  test("gave counts for you, got against you, per currency, never mixed", () => {
    const entries = [entry("ana", 50, Direction.GAVE), entry("ana", 15, Direction.GOT), entry("ana", 20, Direction.GOT, { currency: "USD" })];
    expect(balances_of(entries, "EUR")).toEqual([
      { currency: "EUR", minor: 3500 },
      { currency: "USD", minor: -2000 },
    ]);
  });

  test("float amounts add up exactly", () => {
    const entries = [entry("ana", 0.1, Direction.GAVE), entry("ana", 0.2, Direction.GAVE), entry("ana", 0.3, Direction.GOT)];
    expect(balances_of(entries, "EUR")).toEqual([]);
  });

  test("running balance per row, newest first", () => {
    const rows = ledger_rows([entry("ana", 10, Direction.GAVE, { date: "2026-12-02" }), entry("ana", 4, Direction.GOT, { date: "2026-12-05" }), entry("ana", 30, Direction.GAVE, { date: "2026-11-30" })]);
    expect(rows.map((row) => row.after)).toEqual([3600, 4000, 3000]);
  });
});

describe("overview", () => {
  const file = ledger(entry("ana", 10, Direction.GAVE), entry("bor", 40, Direction.GOT), entry("cene", 80, Direction.GAVE), entry("cene", 80, Direction.GOT));

  test("owes you first, then you owe, then settled", () => {
    expect(summarize(file).map((summary) => [summary.person.id, summary.standing])).toEqual([
      ["ana", Standing.OWES_YOU],
      ["bor", Standing.YOU_OWE],
      ["cene", Standing.SETTLED],
    ]);
  });

  test("totals split by direction", () => {
    expect(totals_of(add_entry(file, entry("cene", 5, Direction.GAVE)))).toEqual({
      owed_to_you: [{ currency: "EUR", minor: 1500 }],
      you_owe: [{ currency: "EUR", minor: 4000 }],
    });
  });

  test("bigger debts sort first within a group", () => {
    const more = add_entry(file, entry("cene", 20, Direction.GAVE));
    expect(summarize(more).map((summary) => summary.person.id)).toEqual(["cene", "ana", "bor"]);
  });
});

describe("settle up", () => {
  test("adds one balancing entry per currency and leaves everyone else alone", () => {
    const file = ledger(entry("ana", 35, Direction.GAVE), entry("ana", 12, Direction.GOT, { currency: "USD" }), entry("bor", 9, Direction.GAVE));
    let id = 0;
    const settled = settle_up(file, "ana", "2026-12-20", 99, () => `s${++id}`);
    const added = settled.entries.slice(file.entries.length);
    expect(added.map((item) => [item.currency, item.amount, item.direction])).toEqual([
      ["EUR", 35, Direction.GOT],
      ["USD", 12, Direction.GAVE],
    ]);
    expect(summarize(settled).find((summary) => summary.person.id === "ana")?.balances).toEqual([]);
    expect(totals_of(settled).owed_to_you).toEqual([{ currency: "EUR", minor: 900 }]);
  });
});

describe("file", () => {
  test("removing a person removes their entries", () => {
    const file = remove_person(ledger(entry("ana", 1, Direction.GAVE), entry("bor", 2, Direction.GAVE)), "ana");
    expect(file.people.map((person) => person.id)).toEqual(["bor", "cene"]);
    expect(file.entries.map((item) => item.person)).toEqual(["bor"]);
  });

  test("schema accepts a ledger and rejects junk", () => {
    expect(LedgerFileSchema.safeParse(ledger(entry("ana", 1, Direction.GAVE))).success).toBe(true);
    expect(LedgerFileSchema.safeParse({ ...EMPTY_FILE, currency: "euro" }).success).toBe(false);
    expect(LedgerFileSchema.safeParse(ledger(entry("ana", -1, Direction.GAVE))).success).toBe(false);
  });
});
