import { z } from "zod";

export const APP_ID = "iou";
export const LEDGER_FILE = "ledger.json";
export const DEFAULT_CURRENCY = "EUR";
export const SETTLE_PURPOSE = "Settled up";

export const Direction = { GAVE: "gave", GOT: "got" } as const;
export type Direction = (typeof Direction)[keyof typeof Direction];

const CurrencySchema = z.string().regex(/^[A-Z]{3}$/);

export const PersonSchema = z.object({ id: z.string(), name: z.string(), created_at: z.number() });
export type Person = z.infer<typeof PersonSchema>;

export const EntrySchema = z.object({
  id: z.string(),
  person: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Always positive, in the currency's major unit (12.5 is 12,50 €); `direction` gives the sign. */
  amount: z.number().positive(),
  currency: CurrencySchema,
  direction: z.enum(Direction),
  purpose: z.string(),
  note: z.string(),
  created_at: z.number(),
});
export type Entry = z.infer<typeof EntrySchema>;

export const LedgerFileSchema = z.object({
  version: z.literal(1),
  currency: CurrencySchema,
  people: z.array(PersonSchema),
  entries: z.array(EntrySchema),
});
export type LedgerFile = z.infer<typeof LedgerFileSchema>;

export const EMPTY_FILE: LedgerFile = { version: 1, currency: DEFAULT_CURRENCY, people: [], entries: [] };

/** One currency's balance in its minor unit (cents). Positive: they owe you. Negative: you owe them. */
export interface Balance {
  currency: string;
  minor: number;
}

const digits_cache = new Map<string, number>();

export function fraction_digits(currency: string): number {
  let digits = digits_cache.get(currency);
  if (digits === undefined) {
    digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
    digits_cache.set(currency, digits);
  }
  return digits;
}

export function to_minor(amount: number, currency: string): number {
  return Math.round(amount * 10 ** fraction_digits(currency));
}

export function from_minor(minor: number, currency: string): number {
  return minor / 10 ** fraction_digits(currency);
}

/**
 * A typed amount: `12`, `12.5`, `12,50`, `1 234,50`, `1.234,50`, `1,234.50` or `1.234.567`. With both separators the
 * last one is the decimal point. A lone separator followed by exactly three digits groups thousands when the currency has
 * fewer than three decimals (`1,000` yen, `1.234` euros); otherwise it's the decimal point. Never rounded: more decimals
 * than the currency has is an error.
 */
function read_amount(text: string, currency: string): { amount: number } | { error: string } {
  const value = text.replace(/[\s\u00a0\u202f']/g, "");
  const invalid = { error: "Enter an amount above zero" };
  if (!/^\d[\d.,]*$/.test(value)) return invalid;
  const digits = fraction_digits(currency);
  const separators = new Set(value.match(/[.,]/g) ?? []);
  let whole = value;
  let fraction = "";
  if (separators.size === 2) {
    const decimal = Math.max(value.lastIndexOf("."), value.lastIndexOf(","));
    if (value.slice(0, decimal).includes(value[decimal])) return invalid;
    whole = value.slice(0, decimal).replace(/[.,]/g, "");
    fraction = value.slice(decimal + 1);
  } else if (separators.size === 1) {
    const parts = value.split([...separators][0]);
    if (parts.length > 2) {
      if (!parts.slice(1).every((part) => part.length === 3)) return invalid;
      whole = parts.join("");
    } else if (parts[1].length === 3 && digits < 3) {
      whole = parts.join("");
    } else {
      [whole, fraction] = parts;
    }
  }
  if (fraction.length > digits) return { error: digits === 0 ? `${currency} has no decimals` : `${currency} has at most ${digits} decimals` };
  const amount = Number(`${whole}.${fraction || "0"}`);
  return Number.isFinite(amount) && amount > 0 ? { amount } : invalid;
}

export function parse_amount(text: string, currency: string): number | null {
  const read = read_amount(text, currency);
  return "amount" in read ? read.amount : null;
}

/** What's wrong with a typed amount, or `null` when `parse_amount` takes it. */
export function amount_error(text: string, currency: string): string | null {
  const read = read_amount(text, currency);
  return "error" in read ? read.error : null;
}

export function format_money(minor: number, currency: string): string {
  return new Intl.NumberFormat([], { style: "currency", currency }).format(from_minor(Math.abs(minor), currency));
}

export function amount_text(amount: number, currency: string): string {
  return amount.toFixed(fraction_digits(currency));
}

export function signed_minor(entry: Entry): number {
  const minor = to_minor(entry.amount, entry.currency);
  return entry.direction === Direction.GAVE ? minor : -minor;
}

export function balances_of(entries: Entry[], default_currency: string): Balance[] {
  const sums = new Map<string, number>();
  for (const entry of entries) sums.set(entry.currency, (sums.get(entry.currency) ?? 0) + signed_minor(entry));
  return [...sums]
    .filter(([, minor]) => minor !== 0)
    .map(([currency, minor]) => ({ currency, minor }))
    .sort((a, b) => Number(b.currency === default_currency) - Number(a.currency === default_currency) || a.currency.localeCompare(b.currency));
}

export function entries_of(file: LedgerFile, person: string): Entry[] {
  return file.entries.filter((entry) => entry.person === person);
}

export const Standing = { OWES_YOU: "owes-you", YOU_OWE: "you-owe", SETTLED: "settled" } as const;
export type Standing = (typeof Standing)[keyof typeof Standing];

export function standing_of(balances: Balance[]): Standing {
  const lead = balances[0];
  if (!lead) return Standing.SETTLED;
  return lead.minor > 0 ? Standing.OWES_YOU : Standing.YOU_OWE;
}

export interface PersonSummary {
  person: Person;
  balances: Balance[];
  standing: Standing;
  count: number;
  last_date: string | null;
}

const STANDING_ORDER: Standing[] = [Standing.OWES_YOU, Standing.YOU_OWE, Standing.SETTLED];

export function summarize(file: LedgerFile): PersonSummary[] {
  return file.people
    .map((person): PersonSummary => {
      const entries = entries_of(file, person.id);
      const balances = balances_of(entries, file.currency);
      return {
        person,
        balances,
        standing: standing_of(balances),
        count: entries.length,
        last_date: entries.reduce<string | null>((last, entry) => (last === null || entry.date > last ? entry.date : last), null),
      };
    })
    .sort((a, b) => {
      const by_standing = STANDING_ORDER.indexOf(a.standing) - STANDING_ORDER.indexOf(b.standing);
      if (by_standing) return by_standing;
      if (a.standing === Standing.SETTLED) return a.person.name.localeCompare(b.person.name);
      const [x, y] = [a.balances[0], b.balances[0]];
      return (
        Number(y.currency === file.currency) - Number(x.currency === file.currency) ||
        x.currency.localeCompare(y.currency) ||
        Math.abs(y.minor) - Math.abs(x.minor) ||
        a.person.name.localeCompare(b.person.name)
      );
    });
}

export interface Totals {
  owed_to_you: Balance[];
  you_owe: Balance[];
}

export function totals_of(file: LedgerFile): Totals {
  const owed = new Map<string, number>();
  const owe = new Map<string, number>();
  for (const person of file.people) {
    for (const balance of balances_of(entries_of(file, person.id), file.currency)) {
      const into = balance.minor > 0 ? owed : owe;
      into.set(balance.currency, (into.get(balance.currency) ?? 0) + Math.abs(balance.minor));
    }
  }
  const list = (sums: Map<string, number>) =>
    [...sums]
      .map(([currency, minor]) => ({ currency, minor }))
      .sort((a, b) => Number(b.currency === file.currency) - Number(a.currency === file.currency) || a.currency.localeCompare(b.currency));
  return { owed_to_you: list(owed), you_owe: list(owe) };
}

export interface LedgerRow {
  entry: Entry;
  after: number;
}

export function ledger_rows(entries: Entry[]): LedgerRow[] {
  const running = new Map<string, number>();
  const rows = [...entries]
    .sort((a, b) => a.date.localeCompare(b.date) || a.created_at - b.created_at)
    .map((entry) => {
      const after = (running.get(entry.currency) ?? 0) + signed_minor(entry);
      running.set(entry.currency, after);
      return { entry, after };
    });
  return rows.reverse();
}

export function add_person(file: LedgerFile, name: string, id: string, now: number): LedgerFile {
  return { ...file, people: [...file.people, { id, name: name.trim(), created_at: now }] };
}

export function rename_person(file: LedgerFile, id: string, name: string): LedgerFile {
  if (!name.trim()) return file;
  return { ...file, people: file.people.map((person) => (person.id === id ? { ...person, name: name.trim() } : person)) };
}

export function remove_person(file: LedgerFile, id: string): LedgerFile {
  return { ...file, people: file.people.filter((person) => person.id !== id), entries: file.entries.filter((entry) => entry.person !== id) };
}

export function name_taken(file: LedgerFile, name: string, except?: string): boolean {
  const key = name.trim().toLocaleLowerCase();
  return file.people.some((person) => person.id !== except && person.name.trim().toLocaleLowerCase() === key);
}

export function add_entry(file: LedgerFile, entry: Entry): LedgerFile {
  return { ...file, entries: [...file.entries, entry] };
}

export function update_entry(file: LedgerFile, entry: Entry): LedgerFile {
  return { ...file, entries: file.entries.map((current) => (current.id === entry.id ? entry : current)) };
}

export function remove_entry(file: LedgerFile, id: string): LedgerFile {
  return { ...file, entries: file.entries.filter((entry) => entry.id !== id) };
}

export function settle_up(file: LedgerFile, person: string, date: string, now: number, new_id: () => string): LedgerFile {
  const settling = balances_of(entries_of(file, person), file.currency).map(
    (balance): Entry => ({
      id: new_id(),
      person,
      date,
      amount: from_minor(Math.abs(balance.minor), balance.currency),
      currency: balance.currency,
      direction: balance.minor > 0 ? Direction.GOT : Direction.GAVE,
      purpose: SETTLE_PURPOSE,
      note: "",
      created_at: now,
    })
  );
  return { ...file, entries: [...file.entries, ...settling] };
}

export function set_currency(file: LedgerFile, currency: string): LedgerFile {
  return CurrencySchema.safeParse(currency).success ? { ...file, currency } : file;
}

export function currency_codes(used: string[]): string[] {
  return [...new Set([...Intl.supportedValuesOf("currency"), ...used])].sort();
}

export function currency_name(code: string): string {
  try {
    return new Intl.DisplayNames([], { type: "currency" }).of(code) ?? code;
  } catch {
    return code;
  }
}
