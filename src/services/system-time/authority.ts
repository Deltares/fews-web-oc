import { shallowRef } from 'vue'
import {
  createSnapshot,
  RESYNC_INTERVAL_MS,
  resolveSystemTimeAt,
  type SystemTimeAnchor,
  type SystemTimeSyncSnapshot,
} from './model'
import { fetchFewsIsoTimestamp } from './fetch'

/**
 * A new time that differs more than this from the running one is a jump. Larger
 * than the interval of the syncs: with a FEWS clock that stands still, each
 * answer is that much behind the running time.
 */
const JUMP_MS = 2 * RESYNC_INTERVAL_MS
/** How long what depends on now waits for the first answer of FEWS */
const MAX_WAIT_MS = 5_000

export class SystemTimeAuthority {
  private anchor: SystemTimeAnchor | undefined
  // Reactive, for what is computed from now
  private readonly jumps = shallowRef(0)
  private readonly awaiting = shallowRef(false)
  private hasAsked = false

  async syncFromBackend(): Promise<SystemTimeSyncSnapshot> {
    // Only the first request is waited for, and not for ever: then `now` is the
    // clock of this computer until FEWS answers
    let maxWait: ReturnType<typeof setTimeout> | undefined
    if (!this.anchor && !this.hasAsked) {
      this.awaiting.value = true
      maxWait = setTimeout(() => (this.awaiting.value = false), MAX_WAIT_MS)
    }
    this.hasAsked = true
    try {
      const systemTime = await fetchFewsIsoTimestamp()
      return this.setAnchor(systemTime.getTime())
    } finally {
      clearTimeout(maxWait)
      this.awaiting.value = false
    }
  }

  setFallbackRunningNow(now = new Date()): SystemTimeSyncSnapshot {
    return this.setAnchor(now.getTime())
  }

  hasAnchor(): boolean {
    return this.anchor !== undefined
  }

  /**
   * Whether the first answer of FEWS is on its way, so `now` is still the clock
   * of this computer. Reactive.
   */
  isAwaitingFews(): boolean {
    return this.awaiting.value
  }

  /**
   * The current system time. What is computed from it is renewed when the time
   * jumps, such as to the first answer of FEWS, and not while it runs.
   */
  now(): Date {
    this.followJumps()
    return new Date(this.read())
  }

  /** The system time at a moment of the clock of this computer */
  fromClientTime(clientTime: Date | number): Date {
    this.followJumps()
    const clientMs = new Date(clientTime).getTime()
    return new Date(clientMs + this.read() - Date.now())
  }

  /** Makes the computed or watcher that reads the time follow its jumps */
  private followJumps(): number {
    return this.jumps.value
  }

  private read(): number {
    return this.anchor
      ? resolveSystemTimeAt(this.anchor, Date.now()).getTime()
      : Date.now()
  }

  private setAnchor(systemTimeMs: number): SystemTimeSyncSnapshot {
    const before = this.read()
    this.anchor = {
      baseSystemTimeMs: systemTimeMs,
      fetchedAtClientMs: Date.now(),
    }
    if (Math.abs(this.read() - before) > JUMP_MS) this.jumps.value++
    return createSnapshot(this.anchor, Date.now())
  }
}

export const systemTimeAuthority = new SystemTimeAuthority()
