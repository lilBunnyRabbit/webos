import type { AppMeta } from "$lib/core/api";

export default {
  description: "Time every trip to the toilet for you, your family or your pets, and see the patterns on a dashboard.",
  keywords: ["poop", "toilet", "bowel", "bristol", "stool", "tracker", "health", "baby", "pet", "dog", "log", "diary"],
  pitch: {
    problem: "When a doctor or vet asks how often and what it looked like, nobody remembers.",
    solution: "Start a timer on the way in, stop it on the way out, and the dashboard keeps count for every profile.",
  },
  example: "log how often the dog goes",
} satisfies AppMeta;
