import { format_average, format_times } from "./log";
import { PatternKind, type DayPattern, type HoursPattern, type Pattern } from "./patterns";

export interface PatternText {
  sentence: string;
  /** The two numbers behind it. */
  numbers: { label: string; value: string }[];
  basis: string;
}

type NameOf = (thing: string) => string;

const BAND_TEXT = ["within 1 hour after", "1–2 hours after", "2–4 hours after", "4–8 hours after"];

/** ADR-105: always a link, never a cause. */
export function describe_pattern(pattern: Pattern, name_of: NameOf): PatternText {
  return pattern.kind === PatternKind.HOURS ? describe_hours(pattern, name_of) : describe_days(pattern, name_of);
}

function describe_days({ kind, a, b, usual, high_average, high_days, other_average, other_days }: DayPattern, name_of: NameOf): PatternText {
  const [first, second] = [name_of(a), name_of(b)];
  const rises = high_average > other_average;
  const change = rises ? "more often" : "less often";
  // With a usual count of 0, a day above it is any day it was logged at all.
  const much = usual === 0 ? first : `more ${first} than usual`;
  const same_day = kind === PatternKind.SAME_DAY;
  let sentence = `${second} comes ${change} the day after ${much}.`;
  if (same_day) sentence = `${second} comes ${change} on days with ${much}.`;
  else if (a === b) sentence = `After a day with ${much}, ${first} comes ${change} the next day${rises ? " too" : ""}.`;
  return {
    sentence,
    numbers: [
      { label: `${second} ${same_day ? `on days with ${much}` : `the day after ${much}`}`, value: `${format_average(high_average)} a day` },
      { label: `${second} ${same_day ? "on other days" : "after other days"}`, value: `${format_average(other_average)} a day` },
    ],
    basis: `${high_days} days against ${other_days} other days.`,
  };
}

function describe_hours({ a, b, band, hits, entries, expected }: HoursPattern, name_of: NameOf): PatternText {
  const [first, second] = [name_of(a), name_of(b)];
  const after = `${BAND_TEXT[band]} ${first}`;
  const chance = Math.round(expected);
  return {
    sentence: hits * 2 >= entries ? `${second} usually comes ${after}.` : `${second} comes ${after} more often than chance explains.`,
    numbers: [
      { label: `${second} ${after}`, value: `${hits} of ${format_times(entries)}` },
      { label: "With your days shuffled", value: chance === 0 ? "Under 1 time" : `About ${format_times(chance)}` },
    ],
    basis: `Every ${second} entry while both were tracked.`,
  };
}
