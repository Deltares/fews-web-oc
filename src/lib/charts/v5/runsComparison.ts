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
  /**
   * The first and last time that all compared runs have in their forecast; those
   * of all values when no two runs can be compared
   */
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

/** From the first to the last value of all of these */
const getWholeTime = (t0: number, scans: LevelScan[]): SharedTime => ({
  t0,
  start: Math.min(...scans.map(({ first }) => first)),
  end: Math.max(...scans.map(({ last }) => last)),
})

/** All values of a run, also those that are not in the shared time */
const getAnyTime = (t0: number): SharedTime => ({
  t0,
  start: -Infinity,
  end: Infinity,
})

/** The time that the forecasts of all of these have values for */
function getSharedTime(t0: number, scans: LevelScan[]): SharedTime | undefined {
  const start = Math.max(...scans.map(({ first }) => first))
  const end = Math.min(...scans.map(({ last }) => last))
  return start <= end ? { t0, start, end } : undefined
}

/**
 * Each forecast from the latest T0 on. The T0 of a run without a forecast in the
 * loaded period says nothing about the others.
 */
function getForecasts(runs: RunValues[]) {
  const hasForecast = runs.map(
    (run) => getForecast(run, run.t0.getTime()).scan !== undefined,
  )
  const t0 = Math.max(
    ...runs
      .filter((_, index) => hasForecast[index])
      .map((run) => run.t0.getTime()),
  )
  const scans = runs.map((run, index) =>
    hasForecast[index] ? getForecast(run, t0).scan : undefined,
  )
  return { t0, scans }
}

/** Of a run that is not compared, in all of its values */
const getRisingMaximum = (
  { max, maxTime, last, hasGaps }: LevelScan,
  hasOtherGaps = false,
): RunMaximum => ({
  max,
  maxTime,
  hasGaps: hasGaps || hasOtherGaps,
  isRising: true,
  ...(maxTime < last ? { flatUntil: last } : {}),
})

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
  const { t0, scans } = getForecasts(runs)
  const withValues = scans.filter((scan) => scan !== undefined)
  const comparable = withValues.filter(({ endsAtMax }) => !endsAtMax)
  const isAnyCompared = comparable.length > 1
  const shared = isAnyCompared
    ? getSharedTime(t0, comparable)
    : getWholeTime(t0, withValues)
  if (withValues.length < 2 || !shared) return undefined

  const [first] = runs
  const compare = (current: RunValues, previous: RunValues, time = shared) =>
    compareEachLevel({ current, previous, levels, periodEnd, shared: time })
  let imprecision = 0
  const compared = runs.map((run, index): ComparedRun => {
    const scan = scans[index]
    if (!scan) return { type: 'noValues', passages: [] }
    // The highest value of a rising run can be outside the shared time, and so
    // can all of its values: the levels are those that it is above there
    const own =
      compare(run, run) ??
      (scan.endsAtMax ? compare(run, run, getAnyTime(t0)) : undefined)
    const passages = own?.levels.map(({ current }) => current) ?? []
    imprecision = Math.max(imprecision, own?.imprecision ?? 0)
    if (scan.endsAtMax) {
      const maximum = getRisingMaximum(scan, own?.current.hasGaps)
      return { type: 'rising', maximum, passages }
    }
    if (!own) return { type: 'noValues', passages: [] }
    const isFirstComparable = scans[0] && !scans[0].endsAtMax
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
