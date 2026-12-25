import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  findNearestRowIndex,
  getSingleT0,
  getTimeLinePosition,
  isTimeInRows,
} from '@/lib/table/tablePosition'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import type { TableTimeLine } from './TableTimeLines.vue'

export type TableTimeId = 't0' | 'now' | 'selected'

/** A button of the status line that brings a time into view */
export interface TableTimeTarget {
  id: TableTimeId
  /** The short text of the button */
  text: string
  /** The time in full, for the hint and for screen readers */
  hint: string
  time: Date
  /** The row to bring into view; undefined when the time is not in the rows */
  rowIndex: number | undefined
}

export interface TableTimesOptions {
  /** The times of the rows in date order, earliest first */
  times: MaybeRefOrGetter<readonly number[]>
  /** The latest row is the first one shown */
  descending: MaybeRefOrGetter<boolean>
  /** The runs of the run line; only one T0 among them is a T0 for the table */
  runs: MaybeRefOrGetter<readonly { t0: Date }[] | undefined>
  /** The system time; undefined hides Now */
  now: MaybeRefOrGetter<Date | undefined>
  selectedDate: MaybeRefOrGetter<Date | undefined>
  rowId: (time: number) => string
}

const MINUTE = 60_000

/**
 * The times the table points at: T0, Now and the selected time. Gives the
 * lines between the rows, what the rows next to a line say to a screen
 * reader, and the buttons of the status line.
 */
export function useTableTimes(options: TableTimesOptions) {
  const { t } = useI18n()
  const { d } = useDisplayDateFormat()

  const t0 = computed(() => getSingleT0(toValue(options.runs)))
  // The line shows whole minutes, so it need not follow every second
  const now = computed<Date | undefined>((previous) => {
    const time = toValue(options.now)?.getTime()
    if (time === undefined || !Number.isFinite(time)) return undefined
    const minute = Math.floor(time / MINUTE) * MINUTE
    return previous?.getTime() === minute ? previous : new Date(minute)
  })

  const marks = computed(() => {
    const result: { id: 't0' | 'now'; time: Date; label: string }[] = []
    if (t0.value) {
      result.push({
        id: 't0',
        time: t0.value,
        label: `${t('runLine.t0Mark')} ${d(t0.value, 'time')}`,
      })
    }
    if (now.value) {
      result.push({
        id: 'now',
        time: now.value,
        label: `${t('timeSeriesTable.now')} ${d(now.value, 'time')}`,
      })
    }
    return result
  })

  const lines = computed<TableTimeLine[]>(() => {
    const times = toValue(options.times)
    const descending = toValue(options.descending)
    return marks.value.flatMap((mark) => {
      const position = getTimeLinePosition(
        times,
        mark.time.getTime(),
        descending,
      )
      if (!position) return []
      // At the first or last row that is shown the label has one side only
      const isFirstShown =
        position.rowIndex === (descending ? times.length - 1 : 0)
      const isLastShown =
        position.rowIndex === (descending ? 0 : times.length - 1)
      let labelSide: TableTimeLine['labelSide'] = 'center'
      if (position.edge === 'top' && isFirstShown) labelSide = 'below'
      if (position.edge === 'bottom' && isLastShown) labelSide = 'above'
      return [
        {
          id: mark.id,
          label: mark.label,
          rowId: options.rowId(times[position.rowIndex]),
          edge: position.edge,
          labelSide,
        },
      ]
    })
  })

  /** Per row id: what a line at that row says, e.g. "from T0 13:00" */
  const rowTexts = computed(() => {
    const texts = new Map<string, string>()
    for (const line of lines.value) {
      const text = t('timeSeriesTable.rowFrom', { time: line.label })
      const previous = texts.get(line.rowId)
      texts.set(line.rowId, previous ? `${previous}, ${text}` : text)
    }
    return texts
  })

  /**
   * The labels of each row with a line: those of lines at the same row are
   * next to each other. For the room they need in the first column.
   */
  const labelSets = computed<string[][]>(() => {
    const byRow = new Map<string, string[]>()
    for (const line of lines.value) {
      byRow.set(line.rowId, [...(byRow.get(line.rowId) ?? []), line.label])
    }
    return [...byRow.values()]
  })

  const targets = computed<TableTimeTarget[]>(() => {
    const times = toValue(options.times)
    const selectedDate = toValue(options.selectedDate)
    const descending = toValue(options.descending)
    const result: TableTimeTarget[] = marks.value.map((mark) => ({
      id: mark.id,
      text: mark.id === 't0' ? t('runLine.t0Mark') : t('timeSeriesTable.now'),
      hint: `${mark.id === 't0' ? t('runLine.t0Mark') : t('timeSeriesTable.now')}, ${d(mark.time, 'tableDateTime')}`,
      time: mark.time,
      rowIndex: getTimeLinePosition(times, mark.time.getTime(), descending)
        ?.rowIndex,
    }))
    if (selectedDate && Number.isFinite(selectedDate.getTime())) {
      const time = selectedDate.getTime()
      result.push({
        id: 'selected',
        text: d(selectedDate, 'time'),
        hint: t('timeSeriesTable.selectedTime', {
          date: d(selectedDate, 'tableDateTime'),
        }),
        time: selectedDate,
        rowIndex: isTimeInRows(times, time)
          ? findNearestRowIndex(times, time)
          : undefined,
      })
    }
    return result
  })

  return { t0, now, lines, rowTexts, labelSets, targets }
}
