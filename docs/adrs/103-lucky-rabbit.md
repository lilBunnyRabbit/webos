# ADR-103: Lucky Rabbit
**Date:** 2026-12-12
**Status:** Implemented

## Context
The owner wants to "materialize luck into a value": a human act turns into a seed, and the seed draws lottery numbers. The owner's unfinished Svelte 4 repo `e-loterija` did this with a canvas drawing, an md5 of its pixels and three fixed games. RNG Tools › Draws already keeps user-defined draw presets and draws them through a pluggable uint32 source (`src/lib/apps/user/rng-tools/draws.ts`). Discussion: [brainstorm](../brainstorm/2026-12-12_luck-app.md).

## Decision
A new user app, **Lucky Rabbit** (`lucky-rabbit`), for desktop and mobile.

- **A cast is one ritual.** The user picks one ritual, performs it and presses Cast. The rituals are:
  - **Draw:** a free scribble on a canvas.
  - **Type:** any text.
  - **Tap:** a rhythm of taps.
  - **Shake:** device motion.
  - **Breathe:** microphone samples.
  - **Look:** camera frames.

  A ritual that the device or browser can't do is shown disabled with the reason. Sensors ask for permission only when their ritual starts.
- **The seed is the raw act with its timing.** Each ritual serialises what was captured with millisecond timestamps (stroke points, keystrokes, tap intervals, sensor samples). The seed is the SHA-256 hex of those bytes, from `crypto.subtle` with no dependency, so every attempt differs. Hashing the content only was rejected, because the same word would give everyone the same ticket.
- **Seed → numbers.** The first 128 bits of the hash seed a small 128-bit generator (sfc32 or xoshiro128\*\*) that yields uint32s. It feeds the shared `draw_preset(preset, source)`, which uses unbiased rejection sampling. The seed is shown and can be copied. Pasting a seed replays the same numbers for the chosen set.
- **Sets come from the kit.** In its own `refactor:` commit, the draw preset model, the source-taking `random_int` and the preset editor move out of RNG Tools into `$kit`. RNG Tools and Lucky Rabbit both import them, and each keeps its own presets. On first run Lucky Rabbit offers e-loterija's games as editable starter sets: Loto 6/1–44, Eurojackpot 5/1–50 + 2/1–12, Vikinglotto 6/1–48 + 1/1–5.
- **Persistence.** One `storage.json` through `storage.file()` in `/var/lib/apps/lucky-rabbit/`, versioned with zod:
  ```ts
  interface LuckyStorage {
    sets: DrawPreset[];
    history: Cast[]; // newest first, capped at 50
  }
  interface Cast {
    id: string;
    at: number;
    ritual: "draw" | "type" | "tap" | "shake" | "breathe" | "look";
    seed: string; // sha-256 hex
    set: DrawPreset; // snapshot, so a later edit doesn't rewrite the ticket
    result: number[][];
  }
  ```
  Raw ritual input is never stored, only its hash.
- **Shell:** nothing. There are no commands or props (owner, 2026-12-12).

## Alternatives Considered
- **A "Luck" source in RNG Tools › Draws.** This is the lightest option, but it buries the ritual in a utility tab.
- **Copying the draws code into the new app.** The two copies drift, and the repo rule says a piece two apps need goes in the kit.
- **Reading RNG Tools' storage.** No app reads another app's storage, and the sets would vanish when RNG Tools is uninstalled.
- **Charging one seed from several rituals.** It's richer, but more UI and harder to explain; it's left for later.
- **md5 like e-loterija.** That needs a dependency, while SHA-256 is built in.

## Consequences
- RNG Tools changes only through the kit move, and its behaviour stays the same.
- Motion, microphone and camera need compat entries and permission prompts. Shake is mostly a phone ritual.
- A seed replays only with the same set lists. The history keeps a snapshot of the set for that reason.

## Revision 2026-12-12 (build)
- **Kit move.** `draws.ts` needs `check_numbers` and `generate_numbers`, so `numbers.ts` moved with it (only what those need, `check_numbers` on a neutral `NumberDraft`; RNG Tools keeps its Number section's settings, defaults and schema), and `as_number` (the editor's number fields) came along: all four files are `$kit/utils/draws`. The editor is `DrawPresetEditor` in `$kit/components/draw-presets`; `check_preset` and the editor take a `noun` so Lucky Rabbit says "set" where RNG Tools says "preset".
- **Generator.** xoshiro128\*\*, state from the seed's first 32 hex digits as four big-endian words; an all-zero state gets 1 in its first word.
- **Storage.** The file carries `version: 1` (the schema's literal), beside `sets` and `history`.
- **Unavailable rituals** stay selectable but dimmed: the stage shows the reason, so it reads on touch too, and Cast stays off.
- **Compat.** Only device motion got an entry (`device-motion`); `getUserMedia` and Web Audio's analyser are Baseline widely available, so microphone and camera need none.
- **Charge.** Each ritual fills a charge bar before Cast enables (thresholds in [the app page](../apps/lucky-rabbit.md#the-act)). Replays aren't added to the history.

## Revision 2026-12-12 (cast for every set)
A cast draws every defined set, not one picked set (owner, after 4.19.0). Each set gets a fresh xoshiro128\*\* from the same seed, so its numbers depend only on the seed and its lists, never on set order or on other sets. The set picker on Cast goes away. `Cast` becomes `{ id, at, ritual, seed, draws: { set: DrawPreset; result: number[][] }[] }`, the storage `version` becomes 2, and a version 1 cast loads as a one-set cast. Replay draws every current set from a pasted seed. Details: [brainstorm](../brainstorm/2026-12-12_luck-app.md).

Built the same day. Also at the owner's call: every list shows its range (`6 of 1–44`) beside its numbers on the result card, in History rows and in Replay, from the cast's own set snapshot, and Copy numbers writes the set name, then one `range: numbers` line per list. Within scope: Cast is enabled only when every set is valid (the error names the set); Replay skips invalid sets and names them. After review: a file that fails the schema (a newer version, corrupt) shows an error state and nothing writes, so it is never overwritten; history drops only the casts that fail to parse, not the whole list.
