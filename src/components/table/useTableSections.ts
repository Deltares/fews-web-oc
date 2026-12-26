import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UiScrollSection } from '@/components/ui/scroll-marks'
import { useDayLabel } from '@/components/logdisplay/useDayLabel'
import { getDisplayTimeZone } from '@/lib/date/timeZone'
import type { TableProblem } from '@/lib/table/problems'
import {
  createTableSections,
  getSectionKinds,
  getSectionPriority,
  groupRunsOn,
  sectionPriority,
  type TableSection,
} from '@/lib/table/tableSections'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { kindCountTexts, kindRunTexts } from './problemTexts'
import type { TableTimeTarget } from './useTableTimes'

export interface TableSectionsOptions {
  /** The times of the rows in date order, earliest first */
  times: MaybeRefOrGetter<readonly number[]>
  /** The problems to mark: those of the kinds the user steps through */
  problems: MaybeRefOrGetter<readonly TableProblem[]>
  descending: MaybeRefOrGetter<boolean>
  /** T0 and Now get a mark of their own */
  timeTargets: MaybeRefOrGetter<readonly TableTimeTarget[]>
}

/** T0 and Now keep their mark when not all marks fit */
const timePriority = sectionPriority.unsaved + 1

/**
 * The marks along the rows of the table, for UiScrollMarks: one for each
 * day in the display time zone, or month or year for rows over a long
 * time, and one for T0 and for Now. A day with a problem says so in words
 * and has a strong mark in the warning colour.
 */
export function useTableSections(options: TableSectionsOptions) {
  const { t } = useI18n()
  const { d } = useDisplayDateFormat()
  const { weekdayLabel } = useDayLabel()

  const sections = computed(() =>
    createTableSections(toValue(options.times), toValue(options.problems), {
      zone: getDisplayTimeZone(),
      descending: toValue(options.descending),
    }),
  )

  function labelOf(section: TableSection) {
    if (section.unit === 'day') return weekdayLabel(section.key)
    if (section.unit === 'year') return d(section.time, 'year')
    return `${d(section.time, 'month')} ${d(section.time, 'year')}`
  }

  function isIn(section: TableSection, time: number) {
    const times = toValue(options.times)
    return time >= times[section.first] && time <= times[section.last]
  }

  /** "2 gaps, 1 unreliable", and what goes on from a day before */
  function detailOf(section: TableSection) {
    const kinds = getSectionKinds(section)
    const started = kinds.map((kind) =>
      t(
        kindCountTexts[kind],
        { count: section.counts[kind] },
        section.counts[kind] ?? 0,
      ),
    )
    const descending = toValue(options.descending)
    const runsOn = groupRunsOn(section.runsOn, descending).map(
      ({ kind, count, until }) => {
        // In the section it ends in, the day alone says nothing
        const date = d(until, isIn(section, until) ? 'shortDateTime' : 'day')
        if (count === 1) {
          return t(
            descending
              ? 'timeSeriesTable.sections.runsFrom'
              : 'timeSeriesTable.sections.runsUntil',
            { kind: t(kindRunTexts[kind]), date },
          )
        }
        // "39 unreliable go on, until 14 Mar": the one that goes on furthest
        return t(
          descending
            ? 'timeSeriesTable.sections.manyRunFrom'
            : 'timeSeriesTable.sections.manyRunUntil',
          { counted: t(kindCountTexts[kind], { count }, count), date },
        )
      },
    )
    const texts = [started.join(', '), ...runsOn].filter(Boolean)
    if (texts.length > 0) return texts.join(' · ')
    return t('timeSeriesTable.rows', section.last - section.first + 1)
  }

  return computed<UiScrollSection[]>(() => {
    const count = toValue(options.times).length
    const descending = toValue(options.descending)
    const indexOf = (row: number) => (descending ? count - 1 - row : row)
    const marks: UiScrollSection[] = sections.value.map((section) => {
      const hasProblem = getSectionKinds(section).length > 0
      return {
        id: section.key,
        index: indexOf(descending ? section.last : section.first),
        label: labelOf(section),
        detail: detailOf(section),
        priority: getSectionPriority(section),
        color: hasProblem ? 'warning' : undefined,
        strong: hasProblem,
      }
    })
    for (const target of toValue(options.timeTargets)) {
      if (target.id === 'selected' || target.rowIndex === undefined) continue
      marks.push({
        id: target.id,
        index: indexOf(target.rowIndex),
        label: target.text,
        detail: d(target.time, 'tableDateTime'),
        priority: timePriority,
        color: 'info',
      })
    }
    // In the order shown; of two marks at one row the day goes first
    return marks
      .map((mark, position) => ({ mark, position }))
      .sort((a, b) => a.mark.index - b.mark.index || a.position - b.position)
      .map(({ mark }) => mark)
  })
}
