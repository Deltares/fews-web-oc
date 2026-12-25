import { intervalToDateRange, type Interval } from '@/lib/TimeControl/interval'
import { defineStore } from 'pinia'
import {
  systemTimeAuthority,
  SystemTimeSyncSnapshot,
} from '@/services/system-time'
import { computed, ref, watch } from 'vue'

export const CLOCK_TICK_MS = 1000
const RESYNC_INTERVAL_MS = 60_000

export const useSystemTimeStore = defineStore('systemTime', () => {
  let intervalTimer: ReturnType<typeof setInterval> | undefined = undefined
  let resyncTimer: ReturnType<typeof setInterval> | undefined = undefined

  const systemTime = ref(systemTimeAuthority.now())
  const lastSyncedAt = ref<Date>()
  const syncError = ref<string>()
  // Whether FEWS has answered at least once; until then the system time is the
  // clock of this computer
  const hasServerTime = ref(false)
  const startTime = ref<Date>()
  const endTime = ref<Date>()
  const selectedInterval = ref<Interval>('default')
  // A preset period is a running window, which moves with the system time
  const isRunningWindow = computed(
    () => typeof selectedInterval.value === 'object',
  )
  // Counts the periods the user selected, including selecting the current
  // period again. It does not change when a running window moves with the
  // system time.
  const periodSelectionCount = ref(0)

  function notifyPeriodSelected() {
    periodSelectionCount.value++
  }

  async function syncFromBackend() {
    syncError.value = undefined

    let snapshot: SystemTimeSyncSnapshot
    try {
      snapshot = await systemTimeAuthority.syncFromBackend()
      hasServerTime.value = true
    } catch (error) {
      snapshot = systemTimeAuthority.hasAnchor()
        ? {
            systemTime: systemTimeAuthority.now(),
            fetchedAtClientMs: Date.now(),
          }
        : systemTimeAuthority.setFallbackRunningNow()

      syncError.value = error instanceof Error ? error.message : String(error)
      console.warn(`Failed to synchronise FEWS system time: ${syncError.value}`)
    }

    systemTime.value = snapshot.systemTime
    lastSyncedAt.value = new Date(snapshot.fetchedAtClientMs)
  }

  async function startClock() {
    await syncFromBackend()

    stopClock()
    intervalTimer = setInterval(() => {
      systemTime.value = systemTimeAuthority.now()
    }, CLOCK_TICK_MS)

    resyncTimer = setInterval(() => {
      void syncFromBackend()
    }, RESYNC_INTERVAL_MS)
  }

  function stopClock() {
    clearInterval(intervalTimer)
    clearInterval(resyncTimer)
    intervalTimer = undefined
    resyncTimer = undefined
  }

  function updateRunningWindow() {
    if (typeof selectedInterval.value !== 'object') return
    const [newStartTime, newEndTime] = intervalToDateRange(
      selectedInterval.value,
      systemTime.value,
    )
    startTime.value = newStartTime
    endTime.value = newEndTime
  }

  watch(selectedInterval, () => {
    if (selectedInterval.value === 'default') {
      startTime.value = undefined
      endTime.value = undefined
    } else {
      updateRunningWindow()
    }
  })

  // Move the running window on each sync, not every clock tick, as a new
  // period reloads the data
  watch(lastSyncedAt, updateRunningWindow)

  void startClock()

  return {
    systemTime,
    lastSyncedAt,
    syncError,
    hasServerTime,
    startTime,
    endTime,
    selectedInterval,
    isRunningWindow,
    periodSelectionCount,
    notifyPeriodSelected,
  }
})
