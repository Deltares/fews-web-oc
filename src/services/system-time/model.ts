/** How often the time of FEWS is asked for */
export const RESYNC_INTERVAL_MS = 60_000
/**
 * How long a request for the time may take before it counts as not answered.
 * Shorter than the interval, so requests without an answer do not pile up.
 */
export const ANSWER_LIMIT_MS = 30_000
/** How long after a request without an answer FEWS is asked again */
export const RETRY_MS = 5_000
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
