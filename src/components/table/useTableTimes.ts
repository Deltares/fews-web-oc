import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  findNearestRowIndex,
  getSingleT0,
  getTimeLinePlacement,
  getTimeLinePosition,
  isTimeInRows,
} from '@/lib/table/tablePosition'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import type { TableTimeLine } from './TableDateMarks.vue'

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
    const result: {
      id: 't0' | 'now'
      time: Date
      /** The short label of the line and the button: "T0" */
      text: string
      /** With the time of day, for a row next to the line: "T0 13:00" */
      label: string
      /** With the date and time in full: "T0, 4 Mar 2025, 13:00" */
      hint: string
    }[] = []
    const add = (id: 't0' | 'now', time: Date, text: string) => {
      result.push({
        id,
        time,
        text,
        label: `${text} ${d(time, 'time')}`,
        hint: `${text}, ${d(time, 'tableDateTime')}`,
      })
    }
    if (t0.value) add('t0', t0.value, t('runLine.t0Mark'))
    if (now.value) add('now', now.value, t('timeSeriesTable.now'))
    return result
  })

  /** The lines between the rows, each with the row that draws it */
  const lines = computed<TableTimeLine[]>(() => {
    const times = toValue(options.times)
    const descending = toValue(options.descending)
    return marks.value.flatMap((mark) => {
      const placement = getTimeLinePlacement(
        times,
        mark.time.getTime(),
        descending,
      )
      if (!placement) return []
      return [
        {
          id: mark.id,
          label: mark.text,
          hint: mark.hint,
          rowId: options.rowId(times[placement.rowIndex]),
          edge: placement.edge,
          labelSide: placement.labelSide,
        },
      ]
    })
  })

  /** Per row id: the lines that row draws */
  const rowLines = computed(() => {
    const byRow = new Map<string, TableTimeLine[]>()
    for (const line of lines.value) {
      byRow.set(line.rowId, [...(byRow.get(line.rowId) ?? []), line])
    }
    return byRow
  })

  /**
   * Per row id: what a line says at the first row at or after its time, e.g.
   * "from T0 13:00". That is not always the row that draws the line.
   */
  const rowTexts = computed(() => {
    const times = toValue(options.times)
    const descending = toValue(options.descending)
    const texts = new Map<string, string>()
    for (const mark of marks.value) {
      const position = getTimeLinePosition(
        times,
        mark.time.getTime(),
        descending,
      )
      if (!position) continue
      const rowId = options.rowId(times[position.rowIndex])
      const text = t('timeSeriesTable.rowFrom', { time: mark.label })
      const previous = texts.get(rowId)
      texts.set(rowId, previous ? `${previous}, ${text}` : text)
    }
    return texts
  })

  /**
   * The labels that are next to each other at one edge of a row and need the
   * most room: the date column keeps a strip that wide for them.
   */
  const stripLabels = computed<string[]>(() => {
    let widest: string[] = []
    const byEdge = new Map<string, string[]>()
    for (const line of lines.value) {
      const key = `${line.rowId}|${line.edge}`
      const labels = [...(byEdge.get(key) ?? []), line.label]
      byEdge.set(key, labels)
      if (labels.join('  ').length > widest.join('  ').length) widest = labels
    }
    return widest
  })

  const targets = computed<TableTimeTarget[]>(() => {
    const times = toValue(options.times)
    const selectedDate = toValue(options.selectedDate)
    const descending = toValue(options.descending)
    const result: TableTimeTarget[] = marks.value.map((mark) => ({
      id: mark.id,
      text: mark.text,
      hint: mark.hint,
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

  return { t0, now, lines, rowLines, rowTexts, stripLabels, targets }
}
