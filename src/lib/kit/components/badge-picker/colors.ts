import type { ChartColor } from "../chart/type";

export { SWATCH } from "../chart/colors";

// Full class names: Tailwind only compiles classes it finds written out.
export const TINT: Record<ChartColor, string> = {
  primary: "bg-primary/15",
  secondary: "bg-secondary/15",
  tertiary: "bg-tertiary/15",
  accent: "bg-accent/15",
  info: "bg-info/15",
  success: "bg-success/15",
  warning: "bg-warning/15",
};

export const COLOR_NAMES: Record<ChartColor, string> = {
  primary: "Brand",
  secondary: "Secondary",
  tertiary: "Tertiary",
  accent: "Accent",
  info: "Blue",
  success: "Green",
  warning: "Amber",
};
