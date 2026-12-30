import type {
  TooltipEntryFormatter,
  TooltipHeaderFormatter,
  TooltipMissingFormatter,
  TooltipMoreFormatter,
} from '@deltares/fews-web-oc-charts'
import { formatBarEntry, getBarTime } from './barTooltip'
import type { FormatNumber } from './useNumberFormat'

type Translate = (
  key: string,
  values?: Record<string, string | number>,
) => string
type FormatDate = (value: number, key: 'dateTime' | 'shortDateTime') => string

/** More rows are hard to read at a glance; the legend has all series */
const MAX_ROWS = 15

/** With many series those with a value come first, then the number of others */
export function createTooltipRows(t: Translate) {
  const formatMore: TooltipMoreFormatter = ({ hidden }) =>
    t('charts.moreRows', { count: hidden })
  return { sortEntries: 'values-first', maxRows: MAX_ROWS, formatMore } as const
}

/**
 * With more series without a value than this, only those that have values at
 * other times keep a row, and with more of those than this none of them do.
 */
export const MAX_MISSING_ROWS = 3

/**
 * Which series without a value have a row: all, those with values at other
 * times, none, or one as no series has a value
 */
type MissingRows = 'all' | 'withValues' | 'none' | 'first'

interface RowCounts {
  /** Rows with a value */
  values: number
  /** Without one now, but with values before or after it */
  withValues: number
  /** Without any value */
  empty: number
}

function getMissingRows({ values, withValues, empty }: RowCounts): MissingRows {
  if (withValues + empty <= MAX_MISSING_ROWS) return 'all'
  if (withValues > 0 && withValues <= MAX_MISSING_ROWS) return 'withValues'
  return values > 0 ? 'none' : 'first'
}

/**
 * The texts of a tooltip along time: the time of the pointer as header, the
 * time of a value that is of another moment, and what a series without a
 * value has. A value of another time never looks like the current one.
 *
 * With many series without a value the header says how many there are, in place
 * of a row for each. The plot asks for the rows one by one, so which of them to
 * show is only known after the last one. `refresh` then has to draw the tooltip
 * again with the given formatter. That is before the browser paints, and only
 * when the choice differs from that of the time before.
 */
export function createTooltipFormatters(
  t: Translate,
  d: FormatDate,
  formatNumber: FormatNumber,
  refresh: (formatMissing: TooltipMissingFormatter) => void = () => undefined,
  getUnit: (markId: string) => string = () => '',
) {
  let rows: MissingRows = 'all'
  let counts: RowCounts | undefined
  let hidden = 0
  let shown = 0

  function getCounts(): RowCounts {
    if (!counts) {
      const current = { values: 0, withValues: 0, empty: 0 }
      counts = current
      hidden = 0
      shown = 0
      queueMicrotask(() => {
        if (counts === current) counts = undefined
        const next = getMissingRows(current)
        if (next === rows) return
        rows = next
        // Another function, as the plot does nothing for the same one
        refresh((context) => formatMissing(context))
      })
    }
    return counts
  }

  // The last one that the plot asks for
  const formatHeader: TooltipHeaderFormatter = ({ x, scale }) => {
    const count = hidden
    const key =
      shown > 0 ? 'charts.otherSeriesWithoutValue' : 'charts.seriesWithoutValue'
    counts = undefined
    hidden = 0
    shown = 0
    if (scale !== 'x' || typeof x !== 'number') return undefined
    const time = d(x, 'dateTime')
    return count > 0 ? [time, t(key, { count })].join('\n') : time
  }

  // Ensembles describe a distribution and keep their own details
  const formatEntry: TooltipEntryFormatter = (entry, context) => {
    const bar = formatBarEntry(context, getUnit, formatNumber)
    if (bar === null) return null
    getCounts().values++
    const { kind, mark, hit, ownX } = context
    // Beside a bar the plot has the time of that place, not of the value
    const barTime = bar && getBarTime(mark, Number(hit.x))
    const time = bar && barTime !== hit.x ? barTime : ownX
    return time === undefined || (kind !== 'series' && kind !== 'layer' && !bar)
      ? bar
      : {
          ...bar,
          details: [
            ...(bar?.details ?? entry.details),
            d(time, 'shortDateTime'),
          ],
        }
  }

  function hasRow(hasValues: boolean): boolean {
    if (rows === 'first') return shown === 0
    return rows === 'all' || (rows === 'withValues' && hasValues)
  }

  const formatMissing: TooltipMissingFormatter = ({
    mark,
    name,
    state,
    lastX,
    nextX,
  }) => {
    // Without a name there is nothing to say this about
    if (!name.trim()) return null
    const hasValues = lastX !== undefined || nextX !== undefined
    getCounts()[hasValues ? 'withValues' : 'empty']++
    if (!hasRow(hasValues)) {
      hidden++
      return null
    }
    shown++
    if (state === 'ended' && lastX !== undefined) {
      return t('charts.endedAt', { time: d(lastX, 'shortDateTime') })
    }
    if (state === 'notStarted' && nextX !== undefined) {
      return t('charts.startsAt', {
        time: d(getBarTime(mark, nextX), 'shortDateTime'),
      })
    }
    return t('charts.noValue')
  }

  return { formatHeader, formatEntry, formatMissing }
}
