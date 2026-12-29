import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { scanLevel } from './levelPassages'
import type { LevelReport, SeriesAbove } from './levelReport'

/** What a series does with a level, in all of its values in view */
export type LevelFact = {
  /** The name of the level, its value and that with the unit */
  name: string
  value: number
  text: string
} & (
  | { type: 'stays' }
  | {
      type: 'above' | 'below'
      from: number
      until: number
      /** Above since the period starts: when it came above is not known */
      isFromStart: boolean
      /** The last value is at this side too: when it ends is not known */
      isOpen: boolean
      /** That last value is the one at the end of the period */
      isUntilPeriodEnd: boolean
      /** It comes at this side again after this time */
      isAgain: boolean
      /** When it is below: which value is above, if no other fact says so */
      above?: 'first' | 'last' | 'both'
    }
)

interface Level {
  name: string
  value: number
  text: string
  series: SeriesAbove
}

const negatedValues = new WeakMap<SeriesData[], SeriesData[]>()

/** To find when a series is below a level by the same rules as above it */
function negate(data: SeriesData[]): SeriesData[] {
  let negated = negatedValues.get(data)
  if (!negated) {
    negated = data.map((event) => ({
      ...event,
      y: event.y === null ? null : -event.y,
    }))
    negatedValues.set(data, negated)
  }
  return negated
}

const isAlwaysAbove = ({ series }: Level) =>
  series.startsAbove && series.endsAbove && series.passages === 1

function getAbove({ name, value, text, series }: Level): LevelFact {
  return {
    type: 'above',
    name,
    value,
    text,
    from: series.start!,
    until: series.end!,
    isFromStart: series.isFromPeriodStart,
    isOpen: series.endsAbove,
    isUntilPeriodEnd: series.isUntilPeriodEnd,
    isAgain: series.passages > 1,
  }
}

function getSide(isFirst: boolean, isLast: boolean) {
  if (isFirst && isLast) return 'both'
  if (isFirst) return 'first'
  return isLast ? 'last' : undefined
}

/**
 * The levels that say the most about a series, the highest one first:
 * - the highest one that it is above at any time
 * - the highest one that it is above at its first and at its last value
 * - the lowest one that it is above at first, but not all the time
 *
 * Nothing tells the chart which level is one for low water. So of the lowest one
 * that a series drops below it says when it is below, and of all others when it
 * is above. Each of these is true for a level of high water too.
 */
export function getLevelFacts(
  report: LevelReport,
  id: string,
  data: SeriesData[],
  values: Map<string, number>,
): LevelFact[] {
  const found = report.passages.flatMap(({ levels, above }) => {
    const series = above.find((candidate) => candidate.id === id)
    return series
      ? levels.map((level): Level => ({
          name: level.name,
          value: values.get(level.id)!,
          text: level.value,
          series,
        }))
      : []
  })
  found.sort((a, b) => b.value - a.value)
  const scanBelow = ({ value }: Level) => scanLevel(negate(data), -value)
  const left = found.filter(
    (level) => level.series.startsAbove && !isAlwaysAbove(level),
  )
  // Not one that it is only equal to
  const dropped = left.findLast((level) => scanBelow(level)?.passages)
  const first = found.find(({ series }) => series.startsAbove)
  const last = found.find(({ series }) => series.endsAbove)
  const told = new Set([found[0], first, last, left.at(-1), dropped])

  return found
    .filter((level) => told.has(level))
    .map((level): LevelFact => {
      const { name, value, text, series } = level
      if (isAlwaysAbove(level)) return { type: 'stays', name, value, text }
      if (level !== dropped) return getAbove(level)
      const below = scanBelow(level)!
      return {
        type: 'below',
        name,
        value,
        text,
        from: below.start!,
        until: below.end!,
        isFromStart: false,
        isOpen: below.endsAbove,
        isUntilPeriodEnd: series.valuesUntil === undefined,
        isAgain: below.passages > 1,
        above: getSide(level === first, level === last),
      }
    })
}
