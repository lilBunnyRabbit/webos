export const ChartColor = {
  PRIMARY: "primary",
  SECONDARY: "secondary",
  TERTIARY: "tertiary",
  ACCENT: "accent",
  INFO: "info",
  SUCCESS: "success",
  WARNING: "warning",
} as const;
export type ChartColor = (typeof ChartColor)[keyof typeof ChartColor];

export interface ChartTick {
  /** Index of the value it labels. */
  at: number;
  text: string;
  /** Which edge of the text sits on the value. `start` and `end` keep a long first or last label inside the card. */
  align?: "start" | "center" | "end";
}

export interface ChartSeries {
  id: string;
  name: string;
  color: ChartColor;
  values: number[];
  /** True where the line breaks before that point. */
  breaks?: boolean[];
}

export interface ChartLevel {
  value: number;
  label: string;
}
