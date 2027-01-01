import type { AppMeta } from "$lib/core/api";

export default {
  description: "Tap each time something happens, see how often it does, and find out what goes together.",
  keywords: ["frequency", "habit", "tracker", "count", "tally", "how often", "pattern", "correlation", "link", "log", "meals", "coffee", "headache", "symptom"],
  pitch: {
    problem: "You can feel that two things go together, but you can't tell if they really do.",
    solution: "One tap logs each time, and the patterns come from your own days, leaving out what could be chance.",
  },
  example: "count how often I eat a day",
} satisfies AppMeta;
