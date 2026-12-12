import type { IconComponent } from "$lib/core/components/ui";
import { Eye as EyeIcon, HandTap as HandTapIcon, Keyboard as KeyboardIcon, Scribble as ScribbleIcon, Vibrate as VibrateIcon, Wind as WindIcon } from "phosphor-svelte";
import { Ritual } from "./seed";

export interface RitualInfo {
  value: Ritual;
  label: string;
  icon: IconComponent;
  hint: string;
}

export const RITUAL_INFO: RitualInfo[] = [
  { value: Ritual.DRAW, label: "Draw", icon: ScribbleIcon, hint: "Scribble anything. Every curve and every pause counts." },
  { value: Ritual.TYPE, label: "Type", icon: KeyboardIcon, hint: "Type a wish, a name, anything. How you type it counts too." },
  { value: Ritual.TAP, label: "Tap", icon: HandTapIcon, hint: "Tap a rhythm on the pad." },
  { value: Ritual.SHAKE, label: "Shake", icon: VibrateIcon, hint: "Hold your phone tight and shake it." },
  { value: Ritual.BREATHE, label: "Breathe", icon: WindIcon, hint: "Breathe or blow into the microphone." },
  { value: Ritual.LOOK, label: "Look", icon: EyeIcon, hint: "Look into the camera and hold still." },
];

export function ritual_info(ritual: Ritual): RitualInfo {
  return RITUAL_INFO.find((info) => info.value === ritual) ?? RITUAL_INFO[0];
}
