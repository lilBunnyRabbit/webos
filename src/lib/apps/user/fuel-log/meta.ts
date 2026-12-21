import type { AppMeta } from "$lib/core/api";

export default {
  description: "Log every fill-up and see how many litres per 100 km your car really uses, what it costs and how fuel prices move.",
  keywords: ["fuel", "petrol", "gas", "diesel", "car", "mileage", "consumption", "l/100km", "litres", "odometer", "fill up", "tank", "cost"],
  pitch: {
    problem: "Not every car tells you how much fuel it burns, and working it out by hand at every fill gets old.",
    solution: "Type the odometer and the litres when you fill up, and the litres per 100 km, the cost and the trends add up by themselves.",
  },
  example: "see what the car uses per 100 km",
} satisfies AppMeta;
