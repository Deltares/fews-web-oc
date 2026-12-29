import type { LevelScan } from './levelPassages'
import {
  compareEachLevel,
  getForecast,
  type ComparedLevel,
  type RunMaximum,
  type RunPassage,
  type RunValues,
  type SharedTime,
} from './runComparison'

/** What a run is in a comparison of three or more */
export interface ComparedRun {
  /**
   * Rising when its highest value is its last one: how high it gets is not
   * known, so it is not compared with the first run
   */
  type: 'compared' | 'rising' | 'noValues'
  /** The highest value: in the shared time, or of a rising run in all of it */
  maximum?: RunMaximum
  /** Of the maxima: this run minus the first one, when they are comparable */
  difference?: { value: number; time?: number }
  /** For each of the levels of the comparison; empty without values */
  passages: RunPassage[]
}

export interface RunsComparison {
  /** The first and last time that all compared runs have in their forecast */
  start: number
  end: number
  /** In the order in which they were given; the others are compared with the first */
  runs: ComparedRun[]
  /** The levels that at least one of the runs is above, also a rising one */
  levels: ComparedLevel[]
  /** Those that none of the values is above; empty when there are no values */
  lowLevels: ComparedLevel[]
  /** All runs are compared and stay below these levels, with no value missing */
  isBelowLowLevels: boolean
  /** See `LevelReport` */
  imprecision?: number
}

export interface CompareManyOptions {
  runs: RunValues[]
  levels: ComparedLevel[]
  periodEnd?: Date
}

const isRising = ({ maxTime, first, last }: LevelScan) =>
  maxTime === last && first < last

/** The time that the forecasts of all of these have values for */
function getSharedTime(t0: number, scans: LevelScan[]): SharedTime | undefined {
  const start = Math.max(...scans.map(({ first }) => first))
  const end = Math.min(...scans.map(({ last }) => last))
  return start <= end ? { t0, start, end } : undefined
}

const negate = (value: number) => (value === 0 ? 0 : -value)

const isAbove = ({ type }: RunPassage) =>
  type !== 'below' && type !== 'notAbove'

/**
 * The runs of one series, over the time that the forecasts of all of them have
 * values for. A run that still rises at its end does not make that time shorter,
 * as it is not compared. Undefined without such a time.
 */
export function compareManyRuns({
  runs,
  levels,
  periodEnd,
}: CompareManyOptions): RunsComparison | undefined {
  const t0 = Math.max(...runs.map((run) => run.t0.getTime()))
  const scans = runs.map((run) => getForecast(run, t0).scan)
  const withValues = scans.filter((scan) => scan !== undefined)
  const comparable = withValues.filter((scan) => !isRising(scan))
  const shared = getSharedTime(
    t0,
    comparable.length > 0 ? comparable : withValues,
  )
  if (withValues.length < 2 || !shared) return undefined

  const [first] = runs
  const compare = (current: RunValues, previous: RunValues) =>
    compareEachLevel({ current, previous, levels, periodEnd, shared })
  let imprecision = 0
  const compared = runs.map((run, index): ComparedRun => {
    const scan = scans[index]
    if (!scan) return { type: 'noValues', passages: [] }
    const own = compare(run, run)
    const passages = own?.levels.map(({ current }) => current) ?? []
    imprecision = Math.max(imprecision, own?.imprecision ?? 0)
    if (isRising(scan)) {
      const { max, maxTime } = scan
      const hasGaps = scan.hasGaps || !!own?.current.hasGaps
      const maximum = { max, maxTime, hasGaps, isRising: true }
      return { type: 'rising', maximum, passages }
    }
    if (!own) return { type: 'noValues', passages: [] }
    const isFirstComparable = scans[0] && !isRising(scans[0])
    const difference =
      index > 0 && isFirstComparable
        ? compare(first, run)?.difference
        : undefined
    return {
      type: 'compared',
      maximum: own.current,
      passages,
      ...(difference
        ? {
            difference: {
              value: negate(difference.value),
              time:
                difference.time === undefined
                  ? undefined
                  : negate(difference.time),
            },
          }
        : {}),
    }
  })

  const isPassed = levels.map((_, index) =>
    compared.some(
      ({ passages }) => passages[index] && isAbove(passages[index]),
    ),
  )
  const hasPassages = compared.some(({ passages }) => passages.length > 0)
  return {
    start: shared.start,
    end: shared.end,
    runs: compared.map((run) => ({
      ...run,
      passages: run.passages.filter((_, index) => isPassed[index]),
    })),
    levels: levels.filter((_, index) => isPassed[index]),
    // Without a value nothing is known, also not that a level is not passed
    lowLevels: hasPassages ? levels.filter((_, index) => !isPassed[index]) : [],
    isBelowLowLevels: compared.every(
      ({ type, passages }) =>
        type === 'compared' &&
        passages.every(
          ({ type }, index) => isPassed[index] || type === 'below',
        ),
    ),
    ...(imprecision > 0 ? { imprecision } : {}),
  }
}
