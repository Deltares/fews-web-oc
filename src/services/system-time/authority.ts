import { shallowRef } from 'vue'
import {
  createSnapshot,
  resolveSystemTimeAt,
  type SystemTimeAnchor,
  type SystemTimeSyncSnapshot,
} from './model'
import { fetchFewsIsoTimestamp } from './fetch'

/** A new time that differs more than this from the running one is a jump */
const JUMP_MS = 60_000

export class SystemTimeAuthority {
  private anchor: SystemTimeAnchor | undefined
  // Reactive, for what is computed from now
  private readonly jumps = shallowRef(0)
  private readonly awaiting = shallowRef(false)

  async syncFromBackend(): Promise<SystemTimeSyncSnapshot> {
    if (!this.anchor) this.awaiting.value = true
    try {
      const systemTime = await fetchFewsIsoTimestamp()
      return this.setAnchor(systemTime.getTime())
    } finally {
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
