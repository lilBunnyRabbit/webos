import { z } from "zod";
import { draw_presets_schema, type DrawPreset, type DrawResult } from "$kit/utils/draws";
import { RITUALS, type Ritual } from "./seed";

export const MAX_HISTORY = 50;

export interface Cast {
  id: string;
  at: number;
  ritual: Ritual;
  seed: string;
  set: DrawPreset;
  result: DrawResult;
}

export interface LuckyStorage {
  version: 1;
  sets: DrawPreset[];
  history: Cast[];
}

// e-loterija's three games, with fixed ids so adding them back never duplicates one already there.
export const STARTER_SETS: DrawPreset[] = [
  { id: "starter-loto", name: "Loto", lists: [{ id: "loto-main", min: 1, max: 44, count: 6 }] },
  {
    id: "starter-eurojackpot",
    name: "Eurojackpot",
    lists: [
      { id: "eurojackpot-main", min: 1, max: 50, count: 5 },
      { id: "eurojackpot-euro", min: 1, max: 12, count: 2 },
    ],
  },
  {
    id: "starter-vikinglotto",
    name: "Vikinglotto",
    lists: [
      { id: "vikinglotto-main", min: 1, max: 48, count: 6 },
      { id: "vikinglotto-viking", min: 1, max: 5, count: 1 },
    ],
  },
];

const cast_schema = z.object({
  id: z.string(),
  at: z.number(),
  ritual: z.enum(RITUALS),
  seed: z.string().regex(/^[0-9a-f]{64}$/),
  set: draw_presets_schema.element,
  result: z.array(z.array(z.number().int())),
});

export const storage_schema = z.object({
  version: z.literal(1),
  sets: draw_presets_schema.catch(() => []),
  history: z.array(cast_schema).catch(() => []),
});

export function empty_storage(): LuckyStorage {
  return { version: 1, sets: STARTER_SETS.map(clone_set), history: [] };
}

export function clone_set(set: DrawPreset): DrawPreset {
  return { ...set, lists: set.lists.map((list) => ({ ...list })) };
}

export function add_cast(history: readonly Cast[], cast: Cast): Cast[] {
  return [cast, ...history].slice(0, MAX_HISTORY);
}

export function missing_starters(sets: readonly DrawPreset[]): DrawPreset[] {
  return STARTER_SETS.filter((starter) => !sets.some((set) => set.id === starter.id)).map(clone_set);
}
