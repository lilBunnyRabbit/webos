import { describe, expect, test } from "vitest";
import {
  Direction,
  EMPTY_FILE,
  LedgerFileSchema,
  Standing,
  add_entry,
  add_person,
  amount_error,
  balances_of,
  ledger_rows,
  let_off,
  let_off_room,
  let_off_totals,
  minor_sum,
  parse_amount,
  remove_entry,
  remove_person,
  settle_up,
  summarize,
  totals_of,
  update_entry,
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
    ["12", "EUR", 12],
    ["12,5", "EUR", 12.5],
    ["12.50", "EUR", 12.5],
    ["1 234,50", "EUR", 1234.5],
    ["1.234,50", "EUR", 1234.5],
    ["1,234.50", "EUR", 1234.5],
    ["1.234", "EUR", 1234],
    ["1,234", "USD", 1234],
    ["1.234.567", "EUR", 1234567],
    ["1,000", "JPY", 1000],
    ["1500", "JPY", 1500],
    ["1.500", "KWD", 1.5],
    ["0", "EUR", null],
    ["-3", "EUR", null],
    ["1,2,3", "EUR", null],
    ["1.234,5.6", "EUR", null],
    ["abc", "EUR", null],
  ])("%s %s → %s", (text, currency, amount) => expect(parse_amount(text, currency)).toBe(amount));

  test("more decimals than the currency has is an error, never rounded", () => {
    expect(parse_amount("10.1234", "EUR")).toBeNull();
    expect(amount_error("10.1234", "EUR")).toBe("EUR has at most 2 decimals");
    expect(parse_amount("12.5", "JPY")).toBeNull();
    expect(amount_error("12.5", "JPY")).toBe("JPY has no decimals");
    expect(amount_error("12,50", "EUR")).toBeNull();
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

  test("order is total across currencies: usual first, then by code, then size", () => {
    const mixed = [entry("ana", 100, Direction.GAVE, { currency: "USD" }), entry("bor", 5, Direction.GAVE, { currency: "GBP" }), entry("cene", 1, Direction.GAVE, { currency: "USD" })];
    const ids = summarize(ledger(...mixed)).map((summary) => summary.person.id);
    expect(ids).toEqual(["bor", "ana", "cene"]);
    expect(summarize(ledger(...[...mixed].reverse())).map((summary) => summary.person.id)).toEqual(ids);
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

describe("let off", () => {
  const loan = entry("ana", 100, Direction.GAVE, { id: "loan" });
  const borrowed = entry("ana", 40, Direction.GOT, { id: "borrowed", currency: "USD" });
  const base = ledger(loan, borrowed);
  const off = (file: LedgerFile, id: string, amount: number, key: string) => let_off(file, id, amount, "", "2026-12-20", 50, key);

  test("counts toward zero like a repayment, both ways, in the loan's currency", () => {
    const file = off(off(base, "loan", 30, "f1"), "borrowed", 10, "f2");
    const added = file.entries.slice(base.entries.length);
    expect(added.map((item) => [item.direction, item.currency, item.covers])).toEqual([
      [Direction.FORGAVE, "EUR", "loan"],
      [Direction.FORGIVEN, "USD", "borrowed"],
    ]);
    expect(balances_of(file.entries, "EUR")).toEqual([
      { currency: "EUR", minor: 7000 },
      { currency: "USD", minor: -3000 },
    ]);
    expect(let_off_totals(file.entries, "EUR")).toEqual({ given: [{ currency: "EUR", minor: 3000 }], received: [{ currency: "USD", minor: 1000 }] });
  });

  test("never more than the loan's amount, only on a loan", () => {
    const file = off(base, "loan", 60, "f1");
    expect(let_off_room(file.entries, loan)).toBe(4000);
    expect(off(file, "loan", 40.01, "f2")).toBe(file);
    expect(off(file, "f1", 1, "f3")).toBe(file);
    const full = off(file, "loan", 40, "f2");
    expect(let_off_room(full.entries, loan)).toBe(0);
    expect(let_off_room(full.entries, loan, "f1")).toBe(6000);
  });

  test("settle up and the overview treat let-offs like repayments", () => {
    const file = off(ledger(loan), "loan", 100, "f1");
    expect(summarize(file)[0].standing).toBe(Standing.SETTLED);
    const partly = off(ledger(loan), "loan", 25, "f1");
    expect(totals_of(partly).owed_to_you).toEqual([{ currency: "EUR", minor: 7500 }]);
    const settled = settle_up(partly, "ana", "2026-12-20", 99, () => "s1");
    expect(settled.entries.at(-1)?.amount).toBe(75);
    expect(balances_of(settled.entries, "EUR")).toEqual([]);
  });

  test("deleting a loan deletes its let-offs; editing it carries currency and direction over", () => {
    const file = off(off(base, "loan", 10, "f1"), "borrowed", 5, "f2");
    expect(remove_entry(file, "loan").entries.map((item) => item.id)).toEqual(["borrowed", "f2"]);
    const edited = update_entry(file, { ...loan, direction: Direction.GOT, currency: "GBP" });
    expect(edited.entries.find((item) => item.id === "f1")).toMatchObject({ direction: Direction.FORGIVEN, currency: "GBP" });
    expect(edited.entries.find((item) => item.id === "f2")).toMatchObject({ direction: Direction.FORGIVEN, currency: "USD" });
  });

  test("never more than they still owe, so a let-off can't flip a balance", () => {
    const repaid = ledger(loan, entry("ana", 100, Direction.GOT, { purpose: "Settled up" }));
    expect(let_off_room(repaid.entries, loan)).toBe(0);
    expect(off(repaid, "loan", 1, "f1")).toBe(repaid);
    const partly = ledger(loan, entry("ana", 70, Direction.GOT));
    expect(let_off_room(partly.entries, loan)).toBe(3000);
    const full = off(partly, "loan", 30, "f1");
    expect(balances_of(full.entries, "EUR")).toEqual([]);
    expect(let_off_room(full.entries, loan)).toBe(0);
    expect(let_off_room(full.entries, loan, "f1")).toBe(3000);
    const big = entry("ana", 150, Direction.GOT);
    expect(let_off_room(ledger(loan, big).entries, big)).toBe(5000);
  });

  test("let-offs add up rounded one by one, the way a new currency counts them", () => {
    expect(minor_sum([10.5, 10.5], "JPY")).toBe(22);
    expect(minor_sum([10.5, 10.5], "EUR")).toBe(2100);
  });

  test("a ledger with let-offs still parses as version 1", () => {
    expect(LedgerFileSchema.safeParse(off(base, "loan", 10, "f1")).success).toBe(true);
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
