import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDayLabel } from '@/components/logdisplay/useDayLabel'
import type { UiScrollSection } from '@/components/ui/scroll-marks'
import { toShortHumanReadableDate } from '@/lib/date'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import { runsOf } from '@/lib/list/runs'
import {
  getTaskStatusCategory,
  isTaskRun,
  TaskStatusCategory,
  type TaskRun,
} from '@/lib/taskruns'
import type { TaskSectionHeader } from '@/services/useTasksRuns/useTaskSections'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'

/** The tasks of a day under a heading */
interface DayOfTasks {
  heading: TaskSectionHeader['label']
  /** Not set for tasks that are not dispatched yet, and a folded heading */
  day?: string
  /** That of the heading for the first day below it */
  index: number
  /** The index of the first task */
  firstTask: number
  tasks: TaskRun[]
}

const hasFailed = (task: TaskRun) =>
  getTaskStatusCategory(task.status) === TaskStatusCategory.Failed

/** The look of failed tasks, as that of critical messages in the logs */
const failedLook = { color: 'error', strong: true, long: true } as const

/** Gives the day of a time; tasks of one day follow each other */
function createDayOf() {
  let start = 0
  let end = 0
  let date: string | undefined
  return (time: number | null) => {
    if (time === null) return undefined
    if (time < start || time >= end) {
      const day = toDisplayDateTime(time).startOf('day')
      start = day.toMillis()
      end = day.plus({ days: 1 }).toMillis()
      date = day.toISODate() ?? undefined
    }
    return date
  }
}

function daysOf(rows: readonly (TaskRun | TaskSectionHeader)[]) {
  const days: DayOfTasks[] = []
  const dayOf = createDayOf()
  rows.forEach((row, index) => {
    if (!isTaskRun(row)) {
      const firstTask = index + 1
      days.push({ heading: row.label, index, firstTask, tasks: [] })
      return
    }
    const last = days.at(-1)
    if (!last) return
    const day = dayOf(row.dispatchTimestamp)
    if (last.tasks.length === 0) last.day = day
    if (last.day === day) {
      last.tasks.push(row)
    } else {
      const { heading } = last
      days.push({ heading, day, index, firstTask: index, tasks: [row] })
    }
  })
  return days
}

/**
 * The marks along the task overview, for UiScrollMarks: one for each day the
 * tasks were dispatched, under each heading, and one where tasks failed.
 */
export function useTaskMarks(
  rows: MaybeRefOrGetter<readonly (TaskRun | TaskSectionHeader)[]>,
) {
  const { t } = useI18n()
  const { weekdayLabel } = useDayLabel()
  const workflows = useAvailableWorkflowsStore()

  const failedText = (count: number) => t('workflow.marks.failed', { count })

  function sectionOf(section: DayOfTasks): UiScrollSection {
    const { heading, day, index, tasks } = section
    const count = tasks.length
    const failed = tasks.filter(hasFailed).length
    const details: string[] = []
    if (failed) details.push(failedText(failed))
    if (count) {
      const key = day ? 'dispatched' : 'waiting'
      details.push(t(`workflow.marks.${key}`, { count }, count))
    }
    const name = t(
      heading === 'Current' ? 'workflow.current' : 'workflow.nonCurrent',
    )
    return {
      id: `${heading}:${day ?? ''}`,
      index,
      label: day ? `${name}, ${weekdayLabel(day)}` : name,
      detail: details.join(', ') || undefined,
      priority: failed ? 1 : 0,
      ...(failed ? failedLook : {}),
    }
  }

  function placesOf({ firstTask, tasks }: DayOfTasks): UiScrollSection[] {
    return runsOf(tasks, hasFailed)
      .filter(({ key }) => key)
      .map(({ index, rows: failed }) => ({
        // New tasks come before the oldest one, so that one names the mark
        id: `failed:${failed.at(-1)!.taskRunId}`,
        index: firstTask + index,
        // Only the marks that fit are named, and there can be many
        get label() {
          return (
            workflows.byId(failed[0].workflowId)?.name ??
            t('workflow.unknownWorkflow')
          )
        },
        get detail() {
          const timeZero = toShortHumanReadableDate(failed[0].timeZeroTimestamp)
          return `T0 ${timeZero}, ${failedText(failed.length)}`
        },
        place: { rows: failed.length, first: true },
        ...failedLook,
      }))
  }

  return computed<UiScrollSection[]>(() =>
    daysOf(toValue(rows)).flatMap((day) => [sectionOf(day), ...placesOf(day)]),
  )
}
