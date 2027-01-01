import { spawn, type WorkerHandle } from "$kit/utils/worker";
import type { PatternInput, PatternReport } from "./patterns";
import type { PatternApi } from "./patterns.worker";
import PatternWorker from "./patterns.worker?worker";

const IDLE_MS = 30_000;

let worker: WorkerHandle<PatternApi> | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;

/** `find_patterns` off the main thread, in one worker for every window, ended once nothing has asked for a while. */
export async function find(input: PatternInput): Promise<PatternReport> {
  clearTimeout(idle);
  if (!worker?.alive) worker = spawn<PatternApi>(PatternWorker, { stopped: "Looking for patterns stopped" });
  const handle = worker;
  try {
    return await handle.call("find", input);
  } finally {
    if (handle.pending === 0) idle = setTimeout(() => handle.terminate(), IDLE_MS);
  }
}
