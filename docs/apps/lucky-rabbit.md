# Lucky Rabbit

Id `lucky-rabbit` · Source: `src/lib/apps/user/lucky-rabbit/` · [ADR-103](../adrs/103-lucky-rabbit.md) · [brainstorm](../brainstorm/2026-12-12_luck-app.md)

## What it does

Turns a human act into lottery numbers. Pick one of six rituals, perform it until the charge bar is full, press Cast. The act and its timing hash to a seed, the seed seeds a generator per set, and every set you have (Loto, Eurojackpot, Vikinglotto to start, or your own) is drawn. Each list shows its range (`6 of 1–44`) beside its numbers. The seed is shown and can be copied; pasting it under History › Replay a seed draws the same numbers again for every set whose lists are unchanged. The last 50 casts are kept with their seeds. A port of the owner's unfinished Svelte 4 `e-loterija` (canvas drawing, md5, an LCG and three fixed games).

No shell commands and no props (ADR-103); `app launch lucky-rabbit` opens it.

## How it works

### Files

| File | Does |
|------|------|
| `seed.ts` | `Ritual`, `encode_act`, `sha256_hex`, `seed_of_act`, xoshiro128\*\*, `seeded_source`, `cast_numbers`, `cast_sets`, `format_range`, `format_draws`, `parse_seed`, `now`, `record` (Node-tested in `seed.test.ts`) |
| `storage.ts` | `storage.json` schema (version 2, reads version 1), `STARTER_SETS`, `add_cast` (cap 50), `missing_starters` |
| `support.ts` | Which rituals this device can do and why not; motion permission; microphone and camera error sentences |
| `rituals.ts` | Label, icon and hint per ritual |
| `rituals/*-ritual.svelte` | One component per ritual: captures the act, reports `charge` (0–1), `collect()` returns the samples |
| `cast-view.svelte`, `sets-view.svelte`, `history-view.svelte` | The three views under the toolbar's Cast · Sets · History |
| `numbers-view.svelte` | One set's drawn numbers as balls, one row per list with its range (`count of min–max`) from the set it was drawn with; later lists in `foreground/8` so a bonus list reads apart |

Sets use the kit: `$kit/utils/draws` (the `DrawPreset` model, `check_preset(draft, "set")`, `draw_preset(preset, source)` with rejection-sampled `random_int`) and `$kit/components/draw-presets` (`DrawPresetEditor`), shared with RNG Tools › Draws. Each app keeps its own sets.

### The act

Every ritual records a flat list of numbers, each sample led by its time from `now()` = `performance.timeOrigin + performance.now()` (wall-clock ms with sub-ms precision). The same act performed twice still differs in its timing, so every cast is unique (ADR-103 rejected hashing content only: the same word would give everyone the same ticket).

| Ritual | Per sample | Charge full at |
|--------|-----------|----------------|
| Draw | `t, x, y, pressure` per pointer move (x, y as fractions of the pad), `t, -1, -1, 0` at each stroke's end; only the pointer that started the stroke draws, a second finger is ignored | stroke length of 1.5 pad diagonals |
| Type | `t, length, …code points of the inserted text` per `input` event; at Cast the whole text's code points are appended | 6 characters (trimmed) |
| Tap | `t, x, y` per `pointerdown` on the pad; a keyboard press (a click with `detail` 0) is `t, 0.5, 0.5` | 8 taps |
| Shake | `t, gx, gy, gz, force, α, β, γ` per `devicemotion` (gravity-including acceleration, force = \|acceleration\| without gravity, or \|g\| − 9.81 where that's missing, rotation rate) | 2.5 s at force ≥ 12 m/s², slower when softer |
| Breathe | `t, rms, …16 waveform values` per animation frame from an `AnalyserNode` (fftSize 512, every 32nd sample); echo cancellation, noise suppression and auto gain off | 3 s above RMS 0.02, quiet time counts at 0.15× |
| Look | `t, …192 lumas` every 100 ms: the front camera drawn into a 16 × 12 `OffscreenCanvas` | 2.5 s |

Samples stop growing at 200 000 numbers (`MAX_SAMPLES`), so a ritual left running doesn't eat memory. Cast is enabled at full charge; **Start over** remounts the ritual (a `{#key}`), dropping its samples. Changing ritual does the same.

### Seed

`encode_act(ritual, samples)` = UTF-8 `lucky-rabbit/1/{ritual}\n` followed by every sample as a little-endian float64. The seed is the SHA-256 of those bytes as 64 lowercase hex digits (`crypto.subtle`, no dependency; e-loterija's md5 needed one). The ritual name is in the bytes, so the same numbers from two rituals give two seeds. `lucky-rabbit/1` versions the encoding; changing it changes what a fresh act hashes to, never a stored seed.

### Seed to numbers

The first 128 bits (hex digits 0–31) become four big-endian uint32 words, the state of **xoshiro128\*\*** (Blackman and Vigna), which yields uint32s. An all-zero state would stay zero, so its first word becomes 1 (one seed in 2^128). The generator feeds `draw_preset(set, source)` from the kit: per list, a partial Fisher–Yates over the range for spans up to 100 000, and above that repeated `random_int` draws into a `Set` that skips repeats, both on `random_int`'s rejection sampling (unbiased for any span), then sorted. The same seed and the same lists always give the same numbers; another set (or an edited one) gives other numbers. `seed.test.ts` pins the generator to the reference outputs for state 1, 2, 3, 4 (11520, 0, 5927040).

A cast draws every set (`cast_sets`), each with a fresh generator from the same seed. A set's numbers depend only on the seed and its lists: adding, removing or reordering sets never changes another set's numbers, and two sets with identical lists draw identical numbers (owner: "the same seed should produce the same values. it doesnt matter the order of sets"). Cast stays off while any set is invalid; the error names the set and links to Sets.

### Availability

`check_support()` runs once per Cast view:

- **Draw, Type, Tap:** always.
- **Shake:** no `DeviceMotionEvent` → "This browser can't read motion." Where `DeviceMotionEvent.requestPermission` exists (iOS Safari) it counts as available, since the permission can only be asked from a tap. Elsewhere it listens 1 s for a `devicemotion` with real values: desktop Chrome has the API but fires nothing, or one event of nulls → "No motion sensor here. Shake works on phones and tablets."
- **Breathe, Look:** no `getUserMedia` → can't; otherwise `enumerateDevices()` must list an `audioinput` / `videoinput` (kinds show before any permission).

An unavailable ritual stays selectable but dimmed; the stage shows the reason instead of the ritual, and Cast stays off. Sensors ask for permission only when their ritual's Start button is pressed (ADR-103): Shake calls `requestPermission` there, Breathe creates its `AudioContext` inside that click, before the prompt, so it doesn't start suspended. A refusal shows the sentence from `media_error` and Try again. If Shake hears no event in 2 s after starting, it says so. Streams, timers and listeners stop when the ritual unmounts, including one unmounted while its permission prompt was still open.

### Storage

`/var/lib/apps/lucky-rabbit/storage.json` through `storage.file()`:

```ts
interface LuckyStorage {
  version: 2;
  sets: DrawPreset[];
  history: Cast[]; // newest first, capped at 50
}
interface Cast {
  id: string;
  at: number; // epoch ms
  ritual: "draw" | "type" | "tap" | "shake" | "breathe" | "look";
  seed: string; // sha-256 hex
  draws: { set: DrawPreset; result: number[][] }[]; // one per set, in set order; the set is a snapshot, so a later edit doesn't rewrite the ticket
}
```

A missing file starts with the three starter sets (`STARTER_SETS`, ids `starter-loto`, `starter-eurojackpot`, `starter-vikinglotto`). **Add starter sets** (Sets, and the empty Cast view) adds back only the ones whose id is gone, so it never duplicates. A broken `sets` falls back to empty (zod `.catch`); in `history` each cast is parsed on its own and only broken ones are dropped. A file that fails the schema as a whole (a newer version, a corrupt file) shows "Couldn't read your sets and casts" instead of the views, so nothing writes until it's fixed or removed: the file is never overwritten. A version 1 file (4.19.0, one picked set per cast with `set` and `result` on the cast) loads as version 2, each cast wrapped as a one-set cast, and is written back as version 2 on the next save. The raw act is never stored, only its hash. Per window (`storage.window`): the open view and the ritual.

### Replay

History › Replay a seed takes 64 hex digits (trimmed, any case) and draws every current valid set with `cast_sets`; invalid sets are skipped and named under the field ("Not drawn, needs fixing in Sets: …"). Replays aren't added to history. A cast's own row lists every set it drew, each from the snapshot it was drawn with.

**Copy numbers** (result card) copies every set as its name, then one `6 of 1–44: 3, 12, …` line per list, with a blank line between sets (`format_draws`).

## Limits

- A tab still running 4.19.0 reads a version 2 file as broken and keeps its own starter data; a cast there overwrites the file. Reload old tabs after the update.
- A seed replays only with the same lists: edit a set and old seeds draw other numbers for it. History rows show their own snapshot.
- Shake on a desktop browser that fakes motion events (DevTools sensors) works; on a real desktop it says there's no sensor.
- Breathe's 0.02 RMS threshold is a guess, unmeasured across microphones; a quiet room still charges, about 6.7 times slower than breath (0.15×).
- Charging one seed from several rituals is left for later (ADR-103).
