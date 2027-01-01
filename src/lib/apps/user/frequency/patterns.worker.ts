import { serve } from "$kit/utils/worker/serve";
import { find_patterns, type PatternInput, type PatternReport } from "./patterns";

export interface PatternApi {
  find(input: PatternInput): PatternReport;
}

serve<PatternApi>({ find: find_patterns });
