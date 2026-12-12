import { draw_preset, type DrawList, type DrawPreset, type DrawResult, type RandomSource } from "$kit/utils/draws";

export const Ritual = {
  DRAW: "draw",
  TYPE: "type",
  TAP: "tap",
  SHAKE: "shake",
  BREATHE: "breathe",
  LOOK: "look",
} as const;
export type Ritual = (typeof Ritual)[keyof typeof Ritual];

export const RITUALS = Object.values(Ritual);

const SEED_PATTERN = /^[0-9a-f]{64}$/;
const ACT_FORMAT = "lucky-rabbit/1";

export function parse_seed(text: string): string | null {
  const seed = text.trim().toLowerCase();
  return SEED_PATTERN.test(seed) ? seed : null;
}

// A ritual left running keeps listening; past this the act is long enough and the buffer stops growing.
export const MAX_SAMPLES = 200_000;

export function record(samples: number[], ...values: number[]): void {
  if (samples.length + values.length <= MAX_SAMPLES) samples.push(...values);
}

export function now(): number {
  return performance.timeOrigin + performance.now();
}

export function encode_act(ritual: Ritual, samples: readonly number[]): Uint8Array<ArrayBuffer> {
  const header = new TextEncoder().encode(`${ACT_FORMAT}/${ritual}\n`);
  const bytes = new Uint8Array(header.length + samples.length * 8);
  bytes.set(header);
  const view = new DataView(bytes.buffer, header.length);
  samples.forEach((sample, index) => view.setFloat64(index * 8, sample, true));
  return bytes;
}

export async function sha256_hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function seed_of_act(ritual: Ritual, samples: readonly number[]): Promise<string> {
  return sha256_hex(encode_act(ritual, samples));
}

const rotl = (x: number, k: number) => (x << k) | (x >>> (32 - k));

export function xoshiro128(state: readonly [number, number, number, number]): RandomSource {
  let [s0, s1, s2, s3] = state.map((word) => word >>> 0);
  return () => {
    const result = Math.imul(rotl(Math.imul(s1, 5), 7), 9) >>> 0;
    const t = s1 << 9;
    s2 ^= s0;
    s3 ^= s1;
    s1 ^= s2;
    s0 ^= s3;
    s2 ^= t;
    s3 = rotl(s3, 11);
    return result;
  };
}

export function seeded_source(seed: string): RandomSource {
  const words = [0, 8, 16, 24].map((start) => Number.parseInt(seed.slice(start, start + 8), 16) >>> 0) as [number, number, number, number];
  // An all-zero state stays zero forever.
  if (words.every((word) => word === 0)) words[0] = 1;
  return xoshiro128(words);
}

export function cast_numbers(set: DrawPreset, seed: string): DrawResult {
  return draw_preset(set, seeded_source(seed));
}

export interface SetDraw {
  set: DrawPreset;
  result: DrawResult;
}

// Each set starts its own generator, so its numbers never depend on the other sets or their order.
export function cast_sets(sets: readonly DrawPreset[], seed: string): SetDraw[] {
  return sets.map((set) => ({ set, result: cast_numbers(set, seed) }));
}

export function format_range(list: DrawList): string {
  return `${list.count} of ${list.min}–${list.max}`;
}

export function format_draws(draws: readonly SetDraw[]): string {
  return draws
    .map(({ set, result }) => [set.name, ...set.lists.map((list, index) => `${format_range(list)}: ${(result[index] ?? []).join(", ")}`)].join("\n"))
    .join("\n\n");
}
