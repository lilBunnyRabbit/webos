import type { ChartColor } from "./type";

// Full class names: Tailwind only compiles classes it finds written out.
export const FILL: Record<ChartColor, string> = {
  primary: "fill-primary",
  secondary: "fill-secondary",
  tertiary: "fill-tertiary",
  accent: "fill-accent",
  info: "fill-info",
  success: "fill-success",
  warning: "fill-warning",
};

export const STROKE: Record<ChartColor, string> = {
  primary: "stroke-primary",
  secondary: "stroke-secondary",
  tertiary: "stroke-tertiary",
  accent: "stroke-accent",
  info: "stroke-info",
  success: "stroke-success",
  warning: "stroke-warning",
};

export const SWATCH: Record<ChartColor, string> = {
  primary: "bg-primary",
  secondary: "bg-secondary",
  tertiary: "bg-tertiary",
  accent: "bg-accent",
  info: "bg-info",
  success: "bg-success",
  warning: "bg-warning",
};
