import type { AppHighlight } from "$lib/core/api/services/apps/type";
import { Clover as CloverIcon, Fingerprint as FingerprintIcon, Repeat as RepeatIcon, Ticket as TicketIcon } from "phosphor-svelte";

export default [
  { icon: CloverIcon, title: "Six rituals", text: "Draw, type, tap, shake, breathe or look: each turns your act into luck." },
  { icon: FingerprintIcon, title: "Only yours", text: "The seed comes from what you did and exactly when, so no two casts are alike." },
  { icon: RepeatIcon, title: "Replayable", text: "Copy a seed and paste it back later: the same set draws the same numbers." },
  { icon: TicketIcon, title: "Your own games", text: "Loto, Eurojackpot and Vikinglotto to start, and any set of ranges you like." },
] satisfies AppHighlight[];
