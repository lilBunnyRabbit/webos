import { describe, expect, test } from "vitest";
import { cast_numbers, encode_act, parse_seed, seed_of_act, seeded_source, sha256_hex, xoshiro128 } from "./seed";
import { STARTER_SETS, add_cast, empty_storage, missing_starters, storage_schema, type Cast } from "./storage";

describe("xoshiro128**", () => {
  test("matches the reference outputs for state 1, 2, 3, 4", () => {
    const next = xoshiro128([1, 2, 3, 4]);
    expect([next(), next(), next()]).toEqual([11520, 0, 5927040]);
  });

  test("an all-zero seed still moves", () => {
    const next = seeded_source("0".repeat(64));
    expect(new Set(Array.from({ length: 8 }, next)).size).toBeGreaterThan(1);
  });
});

describe("seeds", () => {
  test("sha256_hex is the standard digest", async () => {
    expect(await sha256_hex(new TextEncoder().encode("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  test("the same act gives the same seed and any timing change gives another", async () => {
    const a = await seed_of_act("tap", [1000.25, 0.5, 0.5]);
    expect(await seed_of_act("tap", [1000.25, 0.5, 0.5])).toBe(a);
    expect(await seed_of_act("tap", [1000.5, 0.5, 0.5])).not.toBe(a);
    expect(await seed_of_act("draw", [1000.25, 0.5, 0.5])).not.toBe(a);
    expect(encode_act("tap", [1, 2]).length).toBe("lucky-rabbit/1/tap\n".length + 16);
  });

  test("parse_seed takes 64 hex digits, trimmed and in any case", () => {
    expect(parse_seed(` ${"AB".repeat(32)} `)).toBe("ab".repeat(32));
    expect(parse_seed("ab".repeat(31))).toBeNull();
    expect(parse_seed("zz".repeat(32))).toBeNull();
  });

  test("a seed replays the same numbers for the same set", () => {
    const seed = "3f".repeat(32);
    const [euro] = STARTER_SETS.filter((set) => set.name === "Eurojackpot");
    const result = cast_numbers(euro, seed);
    expect(cast_numbers(euro, seed)).toEqual(result);
    expect(result.map((list) => list.length)).toEqual([5, 2]);
    expect(result[0].every((value) => value >= 1 && value <= 50)).toBe(true);
    expect(new Set(result[0]).size).toBe(5);
    expect(cast_numbers(euro, "40".repeat(32))).not.toEqual(result);
  });
});

describe("storage", () => {
  const cast = (id: string): Cast => ({ id, at: 0, ritual: "type", seed: "a".repeat(64), set: STARTER_SETS[0], result: [[1, 2, 3, 4, 5, 6]] });

  test("history keeps the newest 50", () => {
    let history: Cast[] = [];
    for (let i = 0; i < 55; i++) history = add_cast(history, cast(String(i)));
    expect(history).toHaveLength(50);
    expect(history[0].id).toBe("54");
  });

  test("starts with the three starter sets and only adds back missing ones", () => {
    const data = empty_storage();
    expect(data.sets.map((set) => set.name)).toEqual(["Loto", "Eurojackpot", "Vikinglotto"]);
    expect(missing_starters(data.sets)).toEqual([]);
    expect(missing_starters(data.sets.slice(1)).map((set) => set.name)).toEqual(["Loto"]);
  });

  test("a broken history falls back to empty without losing the sets", () => {
    const parsed = storage_schema.parse({ version: 1, sets: STARTER_SETS, history: [{ id: 1 }] });
    expect(parsed.history).toEqual([]);
    expect(parsed.sets).toHaveLength(3);
  });
});
