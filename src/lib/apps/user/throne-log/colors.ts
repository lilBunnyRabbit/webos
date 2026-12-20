import type { ProfileColor } from "./log";

// Full class names: Tailwind only compiles classes it finds written out.
export const SWATCH: Record<ProfileColor, string> = {
  primary: "bg-primary",
  secondary: "bg-secondary",
  tertiary: "bg-tertiary",
  accent: "bg-accent",
  info: "bg-info",
  success: "bg-success",
  warning: "bg-warning",
};

export const TINT: Record<ProfileColor, string> = {
  primary: "bg-primary/15",
  secondary: "bg-secondary/15",
  tertiary: "bg-tertiary/15",
  accent: "bg-accent/15",
  info: "bg-info/15",
  success: "bg-success/15",
  warning: "bg-warning/15",
};

export const INK: Record<ProfileColor, string> = {
  primary: "text-primary",
  secondary: "text-secondary",
  tertiary: "text-tertiary",
  accent: "text-accent",
  info: "text-info",
  success: "text-success",
  warning: "text-warning",
};

export const STROKE: Record<ProfileColor, string> = {
  primary: "stroke-primary",
  secondary: "stroke-secondary",
  tertiary: "stroke-tertiary",
  accent: "stroke-accent",
  info: "stroke-info",
  success: "stroke-success",
  warning: "stroke-warning",
};

export const FILL: Record<ProfileColor, string> = {
  primary: "fill-primary",
  secondary: "fill-secondary",
  tertiary: "fill-tertiary",
  accent: "fill-accent",
  info: "fill-info",
  success: "fill-success",
  warning: "fill-warning",
};

export const COLOR_NAMES: Record<ProfileColor, string> = {
  primary: "Brand",
  secondary: "Secondary",
  tertiary: "Tertiary",
  accent: "Accent",
  info: "Blue",
  success: "Green",
  warning: "Amber",
};
