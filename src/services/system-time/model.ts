/** How often the time of FEWS is asked for */
export const RESYNC_INTERVAL_MS = 60_000
/** How long after a request without an answer FEWS is asked again */
export const RETRY_MS = 5_000
/** How long the answer to a retry may take */
export const RETRY_LIMIT_MS = 30_000
/** And after each following one; the last stays */
export const RETRY_STEPS_MS = [RETRY_MS, 10_000, 20_000, 30_000]
/** Over how long the pages spread what they ask after a lost connection */
export const VIEW_SPREAD_MS = 3_000
/** How long what depends on now waits for the first answer of FEWS */
export const MAX_WAIT_MS = 5_000

export interface SystemTimeAnchor {
  baseSystemTimeMs: number
  fetchedAtClientMs: number
}

export interface SystemTimeSyncSnapshot {
  systemTime: Date
  fetchedAtClientMs: number
}

export function resolveSystemTimeAt(
  anchor: SystemTimeAnchor,
  nowClientMs: number,
): Date {
  const elapsed = Math.max(0, nowClientMs - anchor.fetchedAtClientMs)
  return new Date(anchor.baseSystemTimeMs + elapsed)
}

export function createSnapshot(
  anchor: SystemTimeAnchor,
  nowClientMs: number,
): SystemTimeSyncSnapshot {
  return {
    systemTime: resolveSystemTimeAt(anchor, nowClientMs),
    fetchedAtClientMs: anchor.fetchedAtClientMs,
  }
}
