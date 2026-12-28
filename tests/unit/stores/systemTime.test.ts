import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'
import { useSystemTimeStore } from '@/stores/systemTime'

let backendTime = new Date('2026-10-29T12:00:00Z')
let backendFails = false
let backendHangs: Promise<void> | undefined
let asked = 0

vi.mock('@/services/system-time', () => ({
  systemTimeAuthority: {
    syncFromBackend: async () => {
      asked++
      await backendHangs
      if (backendFails) throw new Error('no answer')
      return { systemTime: backendTime, fetchedAtClientMs: Date.now() }
    },
    now: () => backendTime,
    hasAnchor: () => true,
  },
}))

async function flush() {
  await vi.advanceTimersByTimeAsync(0)
  await nextTick()
}

describe('useSystemTimeStore', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    backendFails = false
    backendHangs = undefined
    asked = 0
    backendTime = new Date('2026-10-29T12:00:00Z')
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
    setDisplayTimeZone(SYSTEM_TIME_ZONE)
  })

  it('moves a preset period with the system time on each sync', async () => {
    const store = useSystemTimeStore()
    await flush()

    store.selectedInterval = { start: { days: -1 }, end: { hours: 6 } }
    await flush()

    expect(store.isRunningWindow).toBe(true)
    expect(store.startTime).toEqual(new Date('2026-10-28T12:00:00Z'))
    expect(store.endTime).toEqual(new Date('2026-10-29T18:00:00Z'))

    backendTime = new Date('2026-10-29T12:01:00Z')
    await vi.advanceTimersByTimeAsync(60_000)
    await nextTick()

    expect(store.startTime).toEqual(new Date('2026-10-28T12:01:00Z'))
    expect(store.endTime).toEqual(new Date('2026-10-29T18:01:00Z'))
  })

  it('asks again without an answer to the first request', async () => {
    backendHangs = new Promise(() => {})
    useSystemTimeStore()
    await flush()
    expect(asked).toBe(1)

    await vi.advanceTimersByTimeAsync(60_000)
    expect(asked).toBe(2)
  })

  it('says after 5 s that FEWS has not answered yet', async () => {
    let answer!: () => void
    backendHangs = new Promise((resolve) => (answer = resolve))
    const store = useSystemTimeStore()
    await vi.advanceTimersByTimeAsync(4_999)
    expect(store.syncError).toBeUndefined()

    await vi.advanceTimersByTimeAsync(1)
    expect(store.syncError).toBe('No answer yet')
    // Nothing was synchronised
    expect(store.lastSyncedAt).toBeUndefined()
    // Also while it is asked again
    await vi.advanceTimersByTimeAsync(55_000)
    expect(store.syncError).toBe('No answer yet')

    answer()
    await flush()
    expect(store.syncError).toBeUndefined()
    expect(store.hasServerTime).toBe(true)
  })

  it('does not warn when an old attempt fails after a later one was answered', async () => {
    const store = useSystemTimeStore()
    await flush()

    let fail!: (error: Error) => void
    backendHangs = new Promise((_, reject) => (fail = reject))
    await vi.advanceTimersByTimeAsync(60_000)
    backendHangs = undefined
    await vi.advanceTimersByTimeAsync(60_000)
    const attemptedAt = store.lastSyncAttemptAt

    await vi.advanceTimersByTimeAsync(1)
    fail(new Error('No answer'))
    await flush()

    expect(store.syncError).toBeUndefined()
    // It was an attempt all the same
    expect(store.lastSyncAttemptAt).not.toEqual(attemptedAt)
  })

  it('does not warn for a slow answer after the first one', async () => {
    const store = useSystemTimeStore()
    await flush()
    backendHangs = new Promise(() => {})
    await vi.advanceTimersByTimeAsync(70_000)
    expect(store.syncError).toBeUndefined()
  })

  it('keeps a custom period on a sync', async () => {
    const store = useSystemTimeStore()
    await flush()

    const startTime = new Date('2026-10-01T00:00:00Z')
    store.selectedInterval = 'custom'
    store.startTime = startTime
    await flush()

    backendTime = new Date('2026-10-29T12:01:00Z')
    await vi.advanceTimersByTimeAsync(60_000)
    await nextTick()

    expect(store.isRunningWindow).toBe(false)
    expect(store.startTime).toEqual(startTime)
  })

  it('counts period selections, not running window syncs', async () => {
    const store = useSystemTimeStore()
    await flush()
    expect(store.periodSelectionCount).toBe(0)

    store.selectedInterval = { start: { days: -1 }, end: { hours: 6 } }
    store.notifyPeriodSelected()
    await flush()
    expect(store.periodSelectionCount).toBe(1)

    backendTime = new Date('2026-10-29T12:01:00Z')
    await vi.advanceTimersByTimeAsync(60_000)
    await nextTick()
    expect(store.startTime).toEqual(new Date('2026-10-28T12:01:00Z'))
    expect(store.periodSelectionCount).toBe(1)

    // Selecting the same period again
    store.notifyPeriodSelected()
    expect(store.periodSelectionCount).toBe(2)
  })

  it('has a server time only after FEWS has answered, and keeps it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    backendFails = true
    const store = useSystemTimeStore()
    await flush()
    expect(store.lastSyncedAt).toBeUndefined()
    expect(store.lastSyncAttemptAt).toBeDefined()
    expect(store.hasServerTime).toBe(false)

    backendFails = false
    await vi.advanceTimersByTimeAsync(60_000)
    expect(store.hasServerTime).toBe(true)

    backendFails = true
    await vi.advanceTimersByTimeAsync(60_000)
    expect(store.syncError).toBe('no answer')
    expect(store.hasServerTime).toBe(true)
  })

  it('keeps the time of the last answer, and moves the period on', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const store = useSystemTimeStore()
    await flush()
    store.selectedInterval = { start: { days: -1 }, end: { hours: 0 } }
    const answeredAt = store.lastSyncedAt
    const attemptedAt = store.lastSyncAttemptAt
    expect(answeredAt).toBeDefined()
    expect(store.lastSyncedSystemTime).toEqual(backendTime)
    const answer = backendTime

    backendFails = true
    backendTime = new Date('2026-10-29T12:01:00Z')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(store.syncError).toBe('no answer')
    expect(store.lastSyncedAt).toEqual(answeredAt)
    expect(store.lastSyncedSystemTime).toEqual(answer)
    expect(store.lastSyncAttemptAt).not.toEqual(attemptedAt)
    expect(store.startTime).toEqual(new Date('2026-10-28T12:01:00Z'))

    backendFails = false
    await vi.advanceTimersByTimeAsync(60_000)
    expect(store.syncError).toBeUndefined()
    expect(store.lastSyncedAt).not.toEqual(answeredAt)
  })

  it('selects whole days, and the period that was there before', async () => {
    setDisplayTimeZone('UTC')
    const store = useSystemTimeStore()
    await flush()
    const preset = { start: { days: -1 }, end: { hours: 6 } }
    store.selectPeriod({ interval: preset })
    await flush()
    const before = store.getSelectedPeriod()

    store.selectDays(['2026-10-01', '2026-10-03'])
    await flush()
    expect(store.selectedInterval).toBe('custom')
    expect(store.startTime).toEqual(new Date('2026-10-01T00:00:00Z'))
    expect(store.endTime).toEqual(new Date('2026-10-03T23:59:59.999Z'))
    expect(store.periodSelectionCount).toBe(2)

    // The same days, also in another display time zone
    setDisplayTimeZone('Etc/GMT-1')
    await flush()
    expect(store.startTime).toEqual(new Date('2026-09-30T23:00:00Z'))
    setDisplayTimeZone('UTC')

    const days = store.getSelectedPeriod()
    store.selectPeriod(before)
    await flush()
    expect(store.selectedInterval).toEqual(preset)
    expect(store.startTime).toEqual(new Date('2026-10-28T12:00:00Z'))
    expect(store.periodSelectionCount).toBe(3)

    store.selectPeriod(days)
    await flush()
    expect(store.startTime).toEqual(new Date('2026-10-01T00:00:00Z'))

    store.selectPeriod({ interval: 'default' })
    await flush()
    expect(store.startTime).toBeUndefined()
    expect(store.endTime).toBeUndefined()
  })
  it('starts a custom period with the whole days of the preset', async () => {
    setDisplayTimeZone('UTC')
    const store = useSystemTimeStore()
    await flush()
    store.selectDays(['2026-01-01', '2026-01-03'])
    store.selectedInterval = { start: { days: -7 } }
    await flush()
    // Not the days of the earlier custom period in another zone
    setDisplayTimeZone('Etc/GMT-1')
    await flush()
    setDisplayTimeZone('UTC')
    store.selectedInterval = 'custom'
    await flush()
    expect(store.customDays).toEqual(['2026-10-22', '2026-10-29'])
    expect(store.startTime).toEqual(new Date('2026-10-22T00:00:00Z'))
    expect(store.endTime).toEqual(new Date('2026-10-29T23:59:59.999Z'))
  })

  it('selects a period with times, which moves no more', async () => {
    setDisplayTimeZone('UTC')
    const store = useSystemTimeStore()
    await flush()
    store.selectPeriod({ interval: { start: { days: -1 }, end: { hours: 6 } } })
    const count = store.periodSelectionCount
    const [start, end] = ['2026-10-01T14:00:00Z', '2026-10-01T20:00:00Z'].map(
      (text) => new Date(text),
    )
    store.selectRange([start, end])
    expect(store.periodSelectionCount).toBe(count + 1)
    expect(store.customDays).toBeUndefined()

    backendTime = new Date('2026-10-29T12:01:00Z')
    await vi.advanceTimersByTimeAsync(60_000)
    // The same moments in another display time zone
    setDisplayTimeZone('Etc/GMT-1')
    await flush()
    expect(store.requestWindow).toEqual({ startTime: start, endTime: end })

    const typed = store.getSelectedPeriod()
    store.selectDays(['2026-01-01', '2026-01-03'])
    store.selectPeriod(typed)
    expect(store.requestWindow).toEqual({ startTime: start, endTime: end })
  })

  it('selects typed whole days as the calendar does', () => {
    setDisplayTimeZone('UTC')
    const store = useSystemTimeStore()
    store.selectRange([new Date('2026-10-01Z'), new Date('2026-10-04Z')])
    expect(store.customDays).toEqual(['2026-10-01', '2026-10-03'])
    expect(store.endTime).toEqual(new Date('2026-10-03T23:59:59.999Z'))
  })

  it('goes back to a custom period without days', async () => {
    const store = useSystemTimeStore()
    await flush()
    store.selectedInterval = 'custom'
    await flush()
    expect(store.customDays).toBeUndefined()
    const owner = Symbol('chart')
    store.extendPeriod(owner, ['2026-10-01', '2026-10-03'])
    expect(store.isExtendedBy(owner)).toBe(true)
    store.restorePeriod()
    await flush()
    expect(store.selectedInterval).toBe('custom')
    expect(store.customDays).toBeUndefined()
    expect(store.startTime).toBeUndefined()
    expect(store.endTime).toBeUndefined()
  })
})
