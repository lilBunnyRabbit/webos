import type { AppHighlight } from "$lib/core/api/services/apps/type";
import { ChartBar as ChartBarIcon, Timer as TimerIcon, Users as UsersIcon, Sticker as StickerIcon } from "phosphor-svelte";

export default [
  { icon: TimerIcon, title: "One tap in, one tap out", text: "Start the timer when you sit down and stop it when you're done. Forgot? Add it afterwards." },
  { icon: UsersIcon, title: "For the whole house", text: "A profile each for you, the kids or the dog, with its own emoji and colour." },
  { icon: ChartBarIcon, title: "Patterns at a glance", text: "Counts, average time, streaks, time of day and Bristol types, and every profile side by side." },
  { icon: StickerIcon, title: "Right on the desktop", text: "A widget with Start and Stop and today's count." },
] satisfies AppHighlight[];
