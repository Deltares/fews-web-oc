import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { DateTime } from 'luxon'
import { useI18n } from 'vue-i18n'
import type { UiScrollSection } from '@/components/ui/scroll-marks'
import { toHumanReadableTime } from '@/lib/date'
import { levelToColor, logToLevel, type LogMessage } from '@/lib/log'
import type { VirtualScrollItem } from '@/services/useLogDisplayLogs'
import { useDayLabel } from './useDayLabel'

/** The levels that are marked, worst first: as named in a label */
const markedLevels = ['CRITICAL', 'ERROR', 'WARN'] as const
type MarkedLevel = (typeof markedLevels)[number]
type LevelCounts = Record<MarkedLevel, number>
type MarkColor = 'error' | 'warning'

interface Day {
  date: string
  index: number
  count: number
  levels: LevelCounts
}

/** Rows next to each other with messages of the same mark colour */
interface Run {
  date: string
  index: number
  rows: number
  color: MarkColor
  levels: LevelCounts
  /** The time of the first row, as that row shows it */
  time: string
  /** The oldest message: new ones come before it, so it names the run */
  oldest: LogMessage
}

const noLevels = (): LevelCounts => ({ CRITICAL: 0, ERROR: 0, WARN: 0 })

/** The colour of the worst of the levels, that of its icon */
function colorOf(levels: LevelCounts): MarkColor | undefined {
  const worst = markedLevels.find((level) => levels[level] > 0)
  return worst && (levelToColor(worst) as MarkColor)
}

/** The marked levels of messages; an acknowledged one asks for no look */
function levelsOf(logs: readonly LogMessage[]): LevelCounts {
  const levels = noLevels()
  for (const log of logs) {
    if (log.eventAcknowledged) continue
    const level = logToLevel(log)
    if ((markedLevels as readonly string[]).includes(level)) {
      levels[level as MarkedLevel]++
    }
  }
  return levels
}

function add(sum: LevelCounts, levels: LevelCounts) {
  for (const level of markedLevels) sum[level] += levels[level]
}

/** The days of a list, and its runs of critical and warning messages */
function scan(items: readonly VirtualScrollItem[]) {
  const days: Day[] = []
  const runs: Run[] = []
  // The run that the next row can add to
  let open: Run | undefined
  items.forEach((item, index) => {
    if (item.type === 'dateSeparator') {
      days.push({ date: item.date, index, count: 0, levels: noLevels() })
      open = undefined
      return
    }
    const day = days.at(-1)
    if (!day) return
    const levels = levelsOf(item.logs)
    day.count += item.logs.length
    add(day.levels, levels)

    const color = colorOf(levels)
    if (!color) {
      open = undefined
      return
    }
    const oldest = item.logs.at(-1)!
    if (open?.color === color) {
      open.rows++
      open.oldest = oldest
      add(open.levels, levels)
    } else {
      const time = item.logs[0].entryTime
      const run = {
        date: day.date,
        index,
        rows: 1,
        color,
        levels,
        time,
        oldest,
      }
      open = run
      runs.push(run)
    }
  })
  return { days, runs }
}

/**
 * When not all days fit: those with critical messages, then those with
 * warnings, and of each the first of a month, then Mondays, then others
 */
function priorityOf(date: string, color: MarkColor | undefined): number {
  const { day, weekday } = DateTime.fromISO(date)
  let calendar = weekday === 1 ? 1 : 0
  if (day === 1) calendar = 2
  if (!color) return calendar
  return calendar + (color === 'error' ? 6 : 3)
}

function looks(color: MarkColor | undefined) {
  return { color, strong: !!color, long: color === 'error' }
}

/**
 * The marks along a list of logs, for UiScrollMarks: one for each day, its
 * date separator, and one where there are critical or warning messages. A
 * mark has the colour of the worst of its messages that are not acknowledged;
 * critical ones are also longer than warnings. Of the `hiddenRows` at the start
 * the list shows no row, such as the date separator of a list of one day.
 */
export function useDaySections(
  items: MaybeRefOrGetter<readonly VirtualScrollItem[]>,
  hiddenRows = 0,
) {
  const rowOf = (index: number) => Math.max(index - hiddenRows, 0)
  const { t } = useI18n()
  const { weekdayLabel } = useDayLabel()

  /** "3 critical, 2 warnings" */
  function levelTexts(levels: LevelCounts): string[] {
    return markedLevels
      .filter((level) => levels[level] > 0)
      .map((level) =>
        t(
          `logDisplay.markCount.${level}`,
          { count: levels[level] },
          levels[level],
        ),
      )
  }

  return computed<UiScrollSection[]>(() => {
    const { days, runs } = scan(toValue(items))
    const labels = new Map<string, string>()
    const sections: UiScrollSection[] = days.map(
      ({ date, index, count, levels }) => {
        const label = weekdayLabel(date)
        labels.set(date, label)
        const color = colorOf(levels)
        return {
          id: date,
          index: rowOf(index),
          label,
          detail: [
            ...levelTexts(levels),
            t('logDisplay.logCount', { count }, count),
          ].join(', '),
          priority: priorityOf(date, color),
          ...looks(color),
        }
      },
    )
    const places: UiScrollSection[] = runs.map((run) => ({
      id: `${run.date}:${run.oldest.taskRunId}:${run.oldest.id}`,
      index: rowOf(run.index),
      // Only the marks that fit are named, and there can be thousands of runs
      get label() {
        return `${labels.get(run.date)} ${toHumanReadableTime(run.time)}`
      },
      get detail() {
        return levelTexts(run.levels).join(', ')
      },
      place: { rows: run.rows, first: run.color === 'error' },
      ...looks(run.color),
    }))
    return [...sections, ...places].sort((a, b) => a.index - b.index)
  })
}
