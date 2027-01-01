import { spawn, type WorkerHandle } from "$kit/utils/worker";
import { day_key } from "$lib/core/utils/date";
import type { PatternInput, PatternReport } from "./patterns";
import type { PatternApi } from "./patterns.worker";
import PatternWorker from "./patterns.worker?worker";

const IDLE_MS = 30_000;

let worker: WorkerHandle<PatternApi> | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
let latest: { key: string; report: Promise<PatternReport> } | null = null;

/** The last log's answer is kept: going back to Patterns, or a second window, doesn't search the same log again. */
export function find(input: PatternInput): Promise<PatternReport> {
  const key = JSON.stringify([day_key(new Date(input.now)), input.things, input.entries]);
  if (latest?.key === key) return latest.report;
  const report = search(input);
  latest = { key, report };
  report.catch(() => {
    if (latest?.report === report) latest = null;
  });
  return report;
}

/** `find_patterns` off the main thread, in one worker for every window, ended once nothing has asked for a while. */
async function search(input: PatternInput): Promise<PatternReport> {
  clearTimeout(idle);
  if (!worker?.alive) worker = spawn<PatternApi>(PatternWorker, { stopped: "Looking for patterns stopped" });
  const handle = worker;
  try {
    return await handle.call("find", input);
  } finally {
    if (handle.pending === 0) idle = setTimeout(() => handle.terminate(), IDLE_MS);
  }
}
