import { useTimeoutFn } from '@vueuse/core'
import {
  computed,
  onBeforeUnmount,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import { toDisplayDateTimeInputValue } from '@/lib/date/timeZone'
import type { TimeWindow } from '@/lib/TimeControl/requestWindow'
import {
  readTypedTime,
  stepPeriod,
  type Period,
  type TypedTimeError,
} from '@/lib/TimeControl/stepPeriod'
import { useSystemTimeStore } from '@/stores/systemTime'

/** Several steps in a row are one choice, so the data loads once */
export const STEP_PAUSE_MS = 600

type Side = 'start' | 'end'
export type PeriodDraftError = TypedTimeError | 'endBeforeStart'

const MINUTE = 60_000

/** The fields have no seconds: what they show is what is applied */
const toMinute = (date: Date | undefined) =>
  date && new Date(Math.floor(date.getTime() / MINUTE) * MINUTE)

const toText = (date: Date | undefined) =>
  date ? toDisplayDateTimeInputValue(date) : null

/**
 * A period that is typed or stepped through, before it is applied.
 * @param period - The period in use, of which a side can be unknown. The end is
 * exclusive.
 */
export function usePeriodDraft(period: MaybeRefOrGetter<TimeWindow>) {
  const store = useSystemTimeStore()

  /** What the user typed, `null` for a part of a date */
  const edits = ref<Partial<Record<Side, string | null>>>({})
  /** A stepped period, or the one that was in use when the typing began */
  const held = shallowRef<TimeWindow>()
  const isStepped = ref(false)
  const isChecked = ref(false)

  const base = computed<TimeWindow>(() => {
    if (held.value) return held.value
    const { startTime, endTime } = toValue(period)
    return { startTime: toMinute(startTime), endTime: toMinute(endTime) }
  })

  function readSide(side: Side, date: Date | undefined) {
    const edit = edits.value[side]
    const text = toText(date)
    // A text that is not changed keeps its time: it can be there twice
    if (date && (edit === undefined || edit === text)) return { text, date }
    return { text: edit ?? null, ...readTypedTime(edit ?? null, side) }
  }
  const start = computed(() => readSide('start', base.value.startTime))
  const end = computed(() => readSide('end', base.value.endTime))

  const isReversed = computed(
    () =>
      !!start.value.date &&
      !!end.value.date &&
      end.value.date <= start.value.date,
  )
  const draft = computed<Period | undefined>(() =>
    start.value.date && end.value.date && !isReversed.value
      ? [start.value.date, end.value.date]
      : undefined,
  )
  /** What the fields show is not the period in use, but a choice to apply */
  const isChanged = computed(
    () =>
      isStepped.value ||
      (edits.value.start !== undefined &&
        edits.value.start !== toText(base.value.startTime)) ||
      (edits.value.end !== undefined &&
        edits.value.end !== toText(base.value.endTime)),
  )
  /** Not while the user types for the first time */
  const errors = computed<Partial<Record<Side, PeriodDraftError>>>(() => {
    if (!isChecked.value) return {}
    return {
      start: start.value.error,
      end: isReversed.value ? 'endBeforeStart' : end.value.error,
    }
  })

  const pause = useTimeoutFn(apply, STEP_PAUSE_MS, { immediate: false })

  function reset() {
    pause.stop()
    edits.value = {}
    held.value = undefined
    isStepped.value = false
    isChecked.value = false
  }

  function edit(side: Side, text: string | null) {
    pause.stop()
    held.value = base.value
    edits.value = { ...edits.value, [side]: text }
  }

  /** Returns false when the fields have an error */
  function apply(): boolean {
    pause.stop()
    if (!draft.value) {
      isChecked.value = true
      return false
    }
    // A period that was not touched goes on, also when it moves with the time
    if (isChanged.value) store.selectRange(draft.value)
    else reset()
    return true
  }

  /** A step is a choice, also when something else happens in the pause */
  function applyWaitingStep() {
    if (pause.isPending.value) apply()
  }

  /** Moves what the fields show; returns the new period, if there is one */
  function step(direction: 1 | -1): Period | undefined {
    if (!draft.value) {
      isChecked.value = true
      return undefined
    }
    const [startTime, endTime] = stepPeriod(draft.value, direction)
    held.value = { startTime, endTime }
    edits.value = {}
    isStepped.value = true
    isChecked.value = false
    pause.start()
    return [startTime, endTime]
  }

  // Another choice, such as a preset, replaces what is not applied
  watch(() => store.periodSelectionCount, reset, { flush: 'sync' })
  onBeforeUnmount(applyWaitingStep)

  return {
    start,
    end,
    errors,
    isChanged,
    edit,
    apply,
    applyWaitingStep,
    step,
  }
}
