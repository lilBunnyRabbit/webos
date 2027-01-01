import type { ProfileColor } from "./log";

// Full class names: Tailwind only compiles classes it finds written out.
export const INK: Record<ProfileColor, string> = {
  primary: "text-primary",
  secondary: "text-secondary",
  tertiary: "text-tertiary",
  accent: "text-accent",
  info: "text-info",
  success: "text-success",
  warning: "text-warning",
};
