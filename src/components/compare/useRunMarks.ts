import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDayLabel } from '@/components/logdisplay/useDayLabel'
import type { UiScrollSection } from '@/components/ui/scroll-marks'
import { createDayOf } from '@/lib/date/dayOf'
import type { TaskRun } from '@/lib/taskruns'

/** What the marks need of the rows of the panel */
export type RunMarkRow =
  | { kind: 'heading'; key: string; label: string }
  | { kind: 'older'; key: string }
  | { kind: 'run'; run: Pick<TaskRun, 'dispatchTimestamp'> }
  | { kind: 'unknown' }
  | { kind: 'note' }

/** The runs of a day under a heading */
interface DayOfRuns {
  heading: string
  label: string
  /** Not set for runs without a known start, and a heading without runs */
  day?: string
  /** That of the heading for the first day below it */
  index: number
  isFirst: boolean
  count: number
}

/**
 * The marks along the runs of the panel, for UiScrollMarks: one for each day
 * the runs were dispatched, which is what they are sorted by, under each
 * heading.
 */
export function useRunMarks(rows: MaybeRefOrGetter<readonly RunMarkRow[]>) {
  const { t } = useI18n()
  const { weekdayLabel } = useDayLabel()

  function daysOf(): DayOfRuns[] {
    const days: DayOfRuns[] = []
    const dayOf = createDayOf()
    toValue(rows).forEach((row, index) => {
      if (row.kind === 'note') return
      if (row.kind === 'heading' || row.kind === 'older') {
        const label =
          row.kind === 'older' ? t('workflow.nonCurrent') : row.label
        days.push({ heading: row.key, label, index, isFirst: true, count: 0 })
        return
      }
      const last = days.at(-1)
      if (!last) return
      const day =
        row.kind === 'run' ? dayOf(row.run.dispatchTimestamp) : undefined
      if (last.count === 0) last.day = day
      if (last.day === day) last.count++
      else days.push({ ...last, day, index, isFirst: false, count: 1 })
    })
    return days
  }

  return computed<UiScrollSection[]>(() =>
    daysOf().map(({ heading, label, day, index, isFirst, count }) => {
      const key = day ? 'runsDispatched' : 'runCount'
      // Undated runs can be both first and last under a heading
      const undated = isFirst ? '' : 'undated'
      return {
        id: `${heading}:${day ?? undated}`,
        index,
        label: day ? `${label}, ${weekdayLabel(day)}` : label,
        detail: count ? t(`workflow.marks.${key}`, count) : undefined,
        // The headings keep their mark when not all days fit
        priority: isFirst ? 1 : 0,
      }
    }),
  )
}
