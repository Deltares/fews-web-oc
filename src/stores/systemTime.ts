import { intervalToDateRange, type Interval } from '@/lib/TimeControl/interval'
import {
  getRequestWindow,
  type TimeWindow,
} from '@/lib/TimeControl/requestWindow'
import { getWholeDays, type Period } from '@/lib/TimeControl/stepPeriod'
import { defineStore } from 'pinia'
import {
  systemTimeAuthority,
  SystemTimeSyncSnapshot,
} from '@/services/system-time'
import { createConnectionState } from '@/services/system-time/connection'
import {
  SystemTimeError,
  type FetchSystemTimeOptions,
} from '@/services/system-time/fetch'
import {
  MAX_WAIT_MS,
  RESYNC_INTERVAL_MS,
  RETRY_LIMIT_MS,
  RETRY_MS,
  VIEW_SPREAD_MS,
} from '@/services/system-time/model'
import { randomFraction } from '@/services/system-time/random'
import { useFewsAnswers } from '@/services/system-time/useFewsAnswers'
import { useEventListener } from '@vueuse/core'
import { computed, ref, shallowRef, watch } from 'vue'
import { DateTime } from 'luxon'
import { getDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'

export { RESYNC_INTERVAL_MS }
export const CLOCK_TICK_MS = 1000

export interface SelectedPeriod {
  interval: Interval
  /** Of a custom period */
  days?: [string, string]
  /**
   * Of a custom period without days: with times, or none as long as none is
   * chosen
   */
  start?: Date
  end?: Date
}

export const useSystemTimeStore = defineStore('systemTime', () => {
  let intervalTimer: ReturnType<typeof setInterval> | undefined = undefined
  let resyncTimer: ReturnType<typeof setInterval> | undefined = undefined

  const systemTime = ref(systemTimeAuthority.now())
  // The last time FEWS answered, on the clock of this computer
  const lastSyncedAt = ref<Date>()
  // The FEWS time at that moment, to show next to the system time
  const lastSyncedSystemTime = ref<Date>()
  // The last attempt, also one that failed. What follows the system time does
  // not stand still when only the request for the time fails.
  const lastSyncAttemptAt = ref<Date>()
  const syncError = ref<string>()
  // Whether FEWS has answered at least once; until then the system time is the
  // clock of this computer
  const hasServerTime = ref(false)
  // The period that is shown. Both ends change at once: in between it would have
  // another length, which is another period for the zoom of a chart.
  const shownWindow = shallowRef<TimeWindow>({})
  // Until the first answer of FEWS, or until that takes too long
  const isAwaitingFews = ref(true)
  const startTime = computed({
    get: () => shownWindow.value.startTime,
    set: (start) =>
      (shownWindow.value = { ...shownWindow.value, startTime: start }),
  })
  const endTime = computed({
    get: () => shownWindow.value.endTime,
    set: (end) => (shownWindow.value = { ...shownWindow.value, endTime: end }),
  })
  const selectedInterval = ref<Interval>('default')
  const runningRequest = shallowRef<TimeWindow>()
  // The window to ask data for. That of a running window has some room, so it
  // does not change each time that window moves. All displays share it, and so
  // their requests.
  const requestWindow = computed<TimeWindow>(
    () =>
      (isRunningWindow.value ? runningRequest.value : undefined) ??
      shownWindow.value,
  )
  // The first and last day of a custom period, as ISO dates in the display time
  // zone. The last day is included.
  const customDays = ref<[string, string]>()
  // A preset period is a running window, which moves with the system time
  const isRunningWindow = computed(
    () => typeof selectedInterval.value === 'object',
  )
  // A moving period of the clock of this computer is not asked, as it can be
  // another one a moment later
  const isAwaitingPeriod = computed(
    () => isRunningWindow.value && isAwaitingFews.value,
  )
  // Counts the periods the user selected, including selecting the current
  // period again. It does not change when a running window moves with the
  // system time.
  const periodSelectionCount = ref(0)

  function notifyPeriodSelected() {
    periodSelectionCount.value++
  }

  function applyCustomDays() {
    if (selectedInterval.value !== 'custom' || !customDays.value) return
    const zone = getDisplayTimeZone() ?? SYSTEM_TIME_ZONE
    const [start, end] = customDays.value.map((day) =>
      DateTime.fromISO(day, { zone }),
    )
    if (!start.isValid || !end.isValid) return
    shownWindow.value = {
      startTime: start.toJSDate(),
      endTime: end.endOf('day').toJSDate(),
    }
  }

  /** Selects a custom period of whole days, as the period picker does */
  function selectDays(days: [string, string]) {
    customDays.value = days
    selectedInterval.value = 'custom'
    applyCustomDays()
    notifyPeriodSelected()
  }

  /**
   * The whole days of the period that is shown, for a custom period that starts
   * from it. A preset can be open until or from the system time.
   */
  function getShownDays(): [string, string] | undefined {
    if (!startTime.value && !endTime.value) return undefined
    const zone = getDisplayTimeZone() ?? SYSTEM_TIME_ZONE
    const toDay = (date: Date) =>
      DateTime.fromJSDate(date, { zone }).toFormat('yyyy-MM-dd')
    const end = endTime.value
    return [
      toDay(startTime.value ?? systemTime.value),
      // A period ending at midnight does not include the day it ends on
      toDay(end ? new Date(end.getTime() - 1) : systemTime.value),
    ]
  }

  /** What the user selected, to go back to it with `selectPeriod` */
  function getSelectedPeriod(): SelectedPeriod {
    return {
      interval: selectedInterval.value,
      days: customDays.value,
      start: startTime.value,
      end: endTime.value,
    }
  }

  function selectPeriod({ interval, days, start, end }: SelectedPeriod) {
    if (interval === 'custom' && days) {
      selectDays(days)
      return
    }
    selectedInterval.value = interval
    if (interval === 'custom') {
      customDays.value = undefined
      shownWindow.value = { startTime: start, endTime: end }
    }
    notifyPeriodSelected()
  }

  /**
   * Selects a custom period with times, of which the end is exclusive. Whole
   * days are the same period as those chosen in the calendar.
   */
  function selectRange([start, end]: Period) {
    const days = getWholeDays([start, end])
    selectPeriod({ interval: 'custom', days, start, end })
  }

  /** A longer period that charts ask for, as long as it is still selected */
  const extension = shallowRef<{
    previous: SelectedPeriod
    selection: number
    owners: ReadonlySet<symbol>
  }>()
  const activeExtension = computed(() =>
    extension.value?.selection === periodSelectionCount.value
      ? extension.value
      : undefined,
  )
  const isExtended = computed(() => !!activeExtension.value)
  /** What the user selected, without the longer period of a chart */
  const userPeriod = computed(
    () => activeExtension.value?.previous ?? getSelectedPeriod(),
  )
  const isExtendedBy = (owner: symbol) =>
    !!activeExtension.value?.owners.has(owner)

  /** The first of several charts that do this has the period of the user */
  function extendPeriod(owner: symbol, days: [string, string]) {
    const { previous = getSelectedPeriod(), owners = [] } =
      activeExtension.value ?? {}
    selectDays(days)
    extension.value = {
      previous,
      selection: periodSelectionCount.value,
      owners: new Set([...owners, owner]),
    }
  }

  /** Back to the period of the user, for all charts */
  function restorePeriod() {
    if (activeExtension.value) selectPeriod(activeExtension.value.previous)
    extension.value = undefined
  }

  /** Back when no other chart needs the longer period */
  function leaveExtension(owner: symbol) {
    if (!isExtendedBy(owner)) return
    const owners = new Set(activeExtension.value!.owners)
    owners.delete(owner)
    if (owners.size === 0) restorePeriod()
    else extension.value = { ...activeExtension.value!, owners }
  }

  // The attempts are numbered, as an old one can end after a later one
  let attempts = 0
  let answered = 0
  let noAnswer: ReturnType<typeof setTimeout> | undefined
  let askedAt = 0

  /** How long the last answer for the time took */
  let answerMs = 0
  // A retry gets less time than a request in turn, unless FEWS is that slow
  const retryLimitMs = () =>
    Math.min(RESYNC_INTERVAL_MS, Math.max(RETRY_LIMIT_MS, 1.5 * answerMs))

  const answers = useFewsAnswers(onFewsAnswer)
  const connection = createConnectionState(
    () => checkConnection({ keepRedirect: true, limitMs: retryLimitMs() }),
    answers.isHeldBackSince,
  )
  /** The FEWS time of the last contact, while there is no connection */
  const noConnectionSince = computed(() => {
    const contact = connection.lastContact.value
    return connection.isLost.value && contact !== undefined
      ? systemTimeAuthority.fromClientTime(contact)
      : undefined
  })
  /** The views may have missed an answer since the last one for the time */
  let hasMissed = false
  let viewTimer: ReturnType<typeof setTimeout> | undefined

  /**
   * Asks FEWS out of turn, to see whether there is a connection. A check without
   * an answer leaves the views as they are.
   */
  async function checkConnection(options: FetchSystemTimeOptions = {}) {
    // Until the first answer it is asked in turn only
    if (hasServerTime.value) await syncFromBackend(options)
  }

  /** Another request than the one for the time got an answer */
  function onFewsAnswer(isClear: boolean) {
    const wasLost = connection.isLost.value
    if (wasLost && !isClear) {
      // Maybe from the cache: not enough to take the mark away, only to ask
      if (Date.now() - askedAt >= RETRY_MS) void checkConnection()
      return
    }
    connection.contact()
    // For the views to follow
    if (wasLost) void checkConnection()
  }

  /**
   * Keeps the connection state up to date with what a request for the time told.
   * A request that never left tells nothing.
   */
  function followConnection(error: unknown, sentAt: number, isRetry: boolean) {
    // Before the first answer there is a message of its own
    if (!hasServerTime.value || !(error instanceof SystemTimeError)) return
    if (error.failure === 'answered') connection.contact()
    if (error.failure === 'failed' || error.failure === 'timedOut') {
      hasMissed = true
      const hasFailed = error.failure === 'failed'
      connection.unanswered({ askedAt: sentAt, hasFailed, isRetry })
    }
  }

  /** Lets what follows the system time do so, maybe a little later */
  function followViews(delayMs: number) {
    clearTimeout(viewTimer)
    const follow = () => (lastSyncAttemptAt.value = new Date())
    if (delayMs) viewTimer = setTimeout(follow, delayMs)
    else follow()
  }

  /**
   * Takes over an answer of FEWS.
   *
   * @returns how long the views wait before they follow, undefined when they
   * keep what they have
   */
  function followAnswer(
    snapshot: SystemTimeSyncSnapshot,
    attempt: number,
    isCheck: boolean,
  ): number | undefined {
    // The views follow each sync, but not a check that changes nothing for them
    const isStale =
      Date.now() - (lastSyncAttemptAt.value?.getTime() ?? 0) >=
      RESYNC_INTERVAL_MS
    let viewDelayMs: number | undefined = 0
    if (hasMissed) viewDelayMs = randomFraction() * VIEW_SPREAD_MS
    else if (isCheck && !isStale) viewDelayMs = undefined
    hasMissed = false
    connection.contact(snapshot.fetchedAtClientMs)
    answered = Math.max(answered, attempt)
    hasServerTime.value = true
    lastSyncedAt.value = new Date(snapshot.fetchedAtClientMs)
    lastSyncedSystemTime.value = snapshot.systemTime
    // Not before the answer, or a warning goes away during each attempt
    syncError.value = undefined
    return viewDelayMs
  }

  function followFailure(
    error: unknown,
    attempt: number,
    sentAt: number,
    check?: FetchSystemTimeOptions,
  ) {
    // Says nothing anymore when a later attempt was answered
    if (attempt <= answered) return
    syncError.value = error instanceof Error ? error.message : String(error)
    // Not for each check, which follow each other while FEWS is silent
    if (!check) {
      console.warn(`Failed to synchronise FEWS system time: ${syncError.value}`)
    }
    followConnection(error, sentAt, !!check?.keepRedirect)
  }

  /** The time without an answer: that of the last one, running on */
  function runningSnapshot(): SystemTimeSyncSnapshot {
    if (!systemTimeAuthority.hasAnchor()) {
      return systemTimeAuthority.setFallbackRunningNow()
    }
    return {
      systemTime: systemTimeAuthority.now(),
      fetchedAtClientMs: Date.now(),
    }
  }

  async function syncFromBackend(check?: FetchSystemTimeOptions) {
    const attempt = ++attempts
    const sentAt = (askedAt = Date.now())
    // Until the first answer the data uses the clock of this computer, so say
    // so when it takes longer than what waits for it
    clearTimeout(noAnswer)
    if (!hasServerTime.value) {
      noAnswer = setTimeout(() => {
        syncError.value = 'No answer yet'
        isAwaitingFews.value = false
      }, MAX_WAIT_MS)
    }

    let snapshot: SystemTimeSyncSnapshot
    // Undefined: the views keep what they have
    let viewDelayMs: number | undefined
    try {
      snapshot = await systemTimeAuthority.syncFromBackend(check)
      answerMs = Date.now() - sentAt
      viewDelayMs = followAnswer(snapshot, attempt, !!check)
    } catch (error) {
      viewDelayMs = check ? undefined : 0
      snapshot = runningSnapshot()
      followFailure(error, attempt, sentAt, check)
    } finally {
      clearTimeout(noAnswer)
    }

    systemTime.value = snapshot.systemTime
    if (viewDelayMs !== undefined) followViews(viewDelayMs)
  }

  // The browser does not know whether FEWS can be reached, but a change of the
  // network, or a page that is shown again, is a reason to ask at once
  useEventListener(globalThis.window, ['online', 'offline'], () => {
    void checkConnection()
  })
  useEventListener(globalThis.document, 'visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    if (Date.now() - askedAt >= RETRY_MS) void checkConnection()
  })

  async function startClock() {
    stopClock()
    connection.start()
    intervalTimer = setInterval(() => {
      systemTime.value = systemTimeAuthority.now()
    }, CLOCK_TICK_MS)

    resyncTimer = setInterval(() => {
      void syncFromBackend()
    }, RESYNC_INTERVAL_MS)

    // Not before the timers: FEWS is asked again also without this answer
    await syncFromBackend()
  }

  function stopClock() {
    clearInterval(intervalTimer)
    clearInterval(resyncTimer)
    clearTimeout(viewTimer)
    connection.stop()
    intervalTimer = undefined
    resyncTimer = undefined
  }

  function updateRunningWindow(previousRequest?: TimeWindow) {
    if (typeof selectedInterval.value !== 'object') return
    const [newStartTime, newEndTime] = intervalToDateRange(
      selectedInterval.value,
      systemTime.value,
    )
    shownWindow.value = { startTime: newStartTime, endTime: newEndTime }
    runningRequest.value = getRequestWindow(
      shownWindow.value,
      systemTime.value,
      previousRequest,
    )
  }

  // At once, so that a custom period starts from the one that is shown
  watch(
    selectedInterval,
    (interval) => {
      if (interval === 'custom') {
        customDays.value ??= getShownDays()
        applyCustomDays()
        return
      }
      customDays.value = undefined
      if (interval === 'default') {
        shownWindow.value = {}
      } else {
        updateRunningWindow()
      }
    },
    { flush: 'sync' },
  )

  // The same days in another display time zone
  watch(getDisplayTimeZone, applyCustomDays)

  // Move the running window on each sync, also a failed one, not every clock
  // tick, as the charts are drawn again
  watch(lastSyncAttemptAt, () => {
    updateRunningWindow(runningRequest.value)
    // Not before the window has the time of FEWS
    isAwaitingFews.value = false
  })

  void startClock()

  return {
    systemTime,
    lastSyncedAt,
    lastSyncedSystemTime,
    lastSyncAttemptAt,
    syncError,
    hasServerTime,
    noConnectionSince,
    checkConnection,
    startTime,
    endTime,
    requestWindow,
    selectedInterval,
    isRunningWindow,
    isAwaitingPeriod,
    periodSelectionCount,
    notifyPeriodSelected,
    customDays,
    selectDays,
    selectRange,
    getSelectedPeriod,
    selectPeriod,
    isExtended,
    userPeriod,
    isExtendedBy,
    extendPeriod,
    restorePeriod,
    leaveExtension,
  }
})
