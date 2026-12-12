import { z } from "zod";
import type { NumberDraft } from "$kit/utils/draws";

export type NumberSettings = NumberDraft;

export const DEFAULT_NUMBER_SETTINGS: NumberSettings = { min: 1, max: 100, count: 1, unique: false };

export const number_settings_schema = z.object({
  min: z.number().int().nullable(),
  max: z.number().int().nullable(),
  count: z.number().int().nullable(),
  unique: z.boolean(),
});
