import type { AppMeta } from "$lib/core/api";

export default {
  description: "Turn a scribble, a word, a rhythm, a shake, a breath or a look into a seed, and the seed into lottery numbers.",
  keywords: ["luck", "lucky", "lottery", "loto", "eurojackpot", "vikinglotto", "numbers", "seed", "random", "ritual", "draw"],
  pitch: {
    problem: "Lottery numbers from a random generator feel like nobody picked them.",
    solution: "Perform a little ritual and your act becomes the seed that draws them, replayable from that seed.",
  },
  example: "draw lottery numbers from a scribble",
} satisfies AppMeta;
