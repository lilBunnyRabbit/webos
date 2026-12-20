import type { IconComponent } from "$lib/core/components/ui";
import { Briefcase, House, MapPin, Smiley, SmileyMeh, SmileySad, SmileyWink, SmileyXEyes } from "phosphor-svelte";
import type { Place } from "./log";

export const RATING_ICONS: Record<number, IconComponent> = { 1: SmileyXEyes, 2: SmileySad, 3: SmileyMeh, 4: Smiley, 5: SmileyWink };

export const LOCATION_ICONS: Record<Place, IconComponent> = { home: House, work: Briefcase, elsewhere: MapPin };

export const LOCATION_LABELS: Record<Place, string> = { home: "Home", work: "Work", elsewhere: "Elsewhere" };
