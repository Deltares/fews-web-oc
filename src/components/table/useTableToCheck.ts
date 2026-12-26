import { computed, ref, toValue, type MaybeRefOrGetter } from 'vue'
import { useStorage } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import {
  countProblems,
  createSeriesProblems,
  createUnsavedProblems,
  defaultProblemKinds,
  getProblemRow,
  orderProblems,
  problemKinds,
  stepProblem,
  type ProblemKind,
  type ProblemPlace,
  type TableProblem,
} from '@/lib/table/problems'
import type { TableCells } from '@/lib/table/seriesCells'
import type { TableData } from '@/lib/table/tableData'
import { kindStopTexts } from './problemTexts'

/** The kinds to step through are the same in every table, and are kept */
const storageKey = 'weboc-table-to-check-kinds'

export interface TableToCheckOptions {
  /** The rows in date order, earliest first */
  rows: MaybeRefOrGetter<readonly TableData[]>
  /** The series in the order of their columns */
  seriesIds: MaybeRefOrGetter<readonly string[]>
  cells: MaybeRefOrGetter<TableCells>
  /** The rows with a change that is not saved, for each series */
  unsavedRows: MaybeRefOrGetter<ReadonlyMap<string, readonly number[]>>
  descending: MaybeRefOrGetter<boolean>
  /** The cell with the focus, when it is in the table */
  focusedPlace: () => ProblemPlace | undefined
  /** The first and last row in view */
  rowsInView: () => { first: number; last: number }
  nameOf: (seriesId: string) => string
  formatTime: (time: number) => string
  /** Scrolls to the first cell of a problem and gives it the focus */
  goTo: (problem: TableProblem, row: number) => void
}

/**
 * By what it is and when, not by its rows: the rows get other numbers when
 * earlier rows are loaded. Two problems of one kind in one series never
 * share a time, so one that grew with the new rows is still the same.
 */
function sameProblem(a: TableProblem, b: TableProblem) {
  return (
    a.kind === b.kind &&
    a.seriesId === b.seriesId &&
    a.from <= b.to &&
    b.from <= a.to
  )
}

/**
 * What needs a look in the table, and the step to the next and the previous
 * one. The list is made when the rows change, not for a step: a step looks
 * the problem up by halving.
 */
export function useTableToCheck(options: TableToCheckOptions) {
  const { t } = useI18n()

  // What is stored can be anything, and a browser can refuse to store: then
  // the kinds are the default ones, for as long as the page is open
  const stored = useStorage<unknown>(
    storageKey,
    [...defaultProblemKinds],
    undefined,
    {
      onError: () => {},
    },
  )
  const kinds = computed<ProblemKind[]>({
    get: () => {
      const chosen: readonly unknown[] = Array.isArray(stored.value)
        ? stored.value
        : defaultProblemKinds
      return problemKinds.filter((kind) => chosen.includes(kind))
    },
    set: (value) => {
      stored.value = problemKinds.filter((kind) => value.includes(kind))
    },
  })

  const seriesProblems = computed(() =>
    createSeriesProblems(
      toValue(options.rows),
      toValue(options.seriesIds),
      toValue(options.cells),
    ),
  )
  const unsavedProblems = computed(() => {
    const unsavedRows = toValue(options.unsavedRows)
    if (unsavedRows.size === 0) return []
    return createUnsavedProblems(
      toValue(options.rows),
      toValue(options.seriesIds),
      unsavedRows,
    )
  })
  /** Of every kind, in no order: for the marks along the rows too */
  const problems = computed(() => [
    ...unsavedProblems.value,
    ...seriesProblems.value,
  ])
  const counts = computed(() => countProblems(problems.value))
  /** Those of the chosen kinds, as the table shows them */
  const chosen = computed(() => {
    const isChosen = new Set(kinds.value)
    return orderProblems(
      problems.value.filter(({ kind }) => isChosen.has(kind)),
      toValue(options.descending),
    )
  })

  /**
   * Nothing to check: no control. A table with only comments has none
   * either, until the user chose to step through comments. With every kind
   * that has problems switched off it stays, to switch them on again.
   */
  const isShown = computed(
    () =>
      chosen.value.length > 0 ||
      problems.value.some(({ kind }) => kind !== 'comment'),
  )

  const stop = ref<{ problem: TableProblem; wrapped: boolean }>()
  /** The place of the stop in the list of now, from 0 */
  const stopIndex = computed(() => {
    const current = stop.value?.problem
    if (!current) return -1
    return chosen.value.findIndex((problem) => sameProblem(problem, current))
  })

  function placeOf(problem: TableProblem): ProblemPlace {
    return {
      row: getProblemRow(problem, toValue(options.descending)),
      column: problem.column,
    }
  }

  /** From the cell with the focus, else from the last stop while it is in view */
  function getStart(): { place: ProblemPlace; atStop: boolean } {
    const current = chosen.value[stopIndex.value]
    const stopPlace = current && placeOf(current)
    const focused = options.focusedPlace()
    if (focused) {
      return {
        place: focused,
        atStop:
          focused.row === stopPlace?.row && focused.column === stopPlace.column,
      }
    }
    const view = options.rowsInView()
    if (
      stopPlace &&
      stopPlace.row >= Math.min(view.first, view.last) &&
      stopPlace.row <= Math.max(view.first, view.last)
    ) {
      return { place: stopPlace, atStop: true }
    }
    return { place: { row: view.first, column: -1 }, atStop: false }
  }

  function step(direction: 1 | -1) {
    const list = chosen.value
    if (list.length === 0) return
    const { place, atStop } = getStart()
    let next: { index: number; wrapped: boolean } | undefined
    if (atStop) {
      // Two problems can start in one cell: go by the list, not the place
      const index = stopIndex.value + direction
      next = {
        index: (index + list.length) % list.length,
        wrapped: index < 0 || index >= list.length,
      }
    } else {
      next = stepProblem(list, place, direction, toValue(options.descending))
    }
    if (!next) return
    const problem = list[next.index]
    stop.value = { problem, wrapped: next.wrapped }
    options.goTo(problem, placeOf(problem).row)
  }

  function describe(problem: TableProblem) {
    const time =
      problem.from === problem.to
        ? options.formatTime(problem.from)
        : t('timeSeriesTable.toCheck.range', {
            from: options.formatTime(problem.from),
            to: options.formatTime(problem.to),
          })
    return t('timeSeriesTable.toCheck.stop', {
      kind: t(kindStopTexts[problem.kind]),
      name: options.nameOf(problem.seriesId),
      time,
    })
  }

  /** "Gap, Level North, 14:00 to 16:00", for the stop the table is at */
  const stopText = computed(() => {
    const current = chosen.value[stopIndex.value]
    if (!current || !stop.value) return ''
    const text = describe(current)
    if (!stop.value.wrapped) return text
    const isFirst = stopIndex.value === 0
    return t(
      isFirst
        ? 'timeSeriesTable.toCheck.fromTop'
        : 'timeSeriesTable.toCheck.fromEnd',
      { text },
    )
  })

  return {
    kinds,
    problems,
    counts,
    /** Those of the chosen kinds, as the table shows them */
    chosen,
    count: computed(() => chosen.value.length),
    /** From 1; 0 before the first step and when the stop is gone */
    position: computed(() => stopIndex.value + 1),
    stopText,
    isShown,
    step,
  }
}
