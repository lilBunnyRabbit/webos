import { z } from "zod";
import { draw_presets_schema, type DrawPreset } from "$kit/utils/draws";
import { RITUALS, type Ritual, type SetDraw } from "./seed";

export const MAX_HISTORY = 50;

export interface Cast {
  id: string;
  at: number;
  ritual: Ritual;
  seed: string;
  draws: SetDraw[];
}

export interface LuckyStorage {
  version: 2;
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

const cast_fields = {
  id: z.string(),
  at: z.number(),
  ritual: z.enum(RITUALS),
  seed: z.string().regex(/^[0-9a-f]{64}$/),
};
const set_draw_fields = {
  set: draw_presets_schema.element,
  result: z.array(z.array(z.number().int())),
};

const cast_schema = z.object({ ...cast_fields, draws: z.array(z.object(set_draw_fields)).min(1) });

// One broken cast drops only itself, never the rest of the history.
function casts_of<T extends z.ZodType>(schema: T) {
  return z
    .array(z.unknown())
    .catch(() => [])
    .transform((items) =>
      items.flatMap((item) => {
        const parsed = schema.safeParse(item);
        return parsed.success ? [parsed.data] : [];
      })
    );
}

// Version 1 cast one picked set; it reads as a cast of that one set.
const cast_v1_schema = z
  .object({ ...cast_fields, ...set_draw_fields })
  .transform(({ set, result, ...cast }): Cast => ({ ...cast, draws: [{ set, result }] }));

const sets_schema = draw_presets_schema.catch(() => []);

const storage_v2_schema = z.object({
  version: z.literal(2),
  sets: sets_schema,
  history: casts_of(cast_schema),
});

const storage_v1_schema = z
  .object({
    version: z.literal(1),
    sets: sets_schema,
    history: casts_of(cast_v1_schema),
  })
  .transform(({ sets, history }): LuckyStorage => ({ version: 2, sets, history }));

export const storage_schema = z.union([storage_v2_schema, storage_v1_schema]);

export function empty_storage(): LuckyStorage {
  return { version: 2, sets: STARTER_SETS.map(clone_set), history: [] };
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
