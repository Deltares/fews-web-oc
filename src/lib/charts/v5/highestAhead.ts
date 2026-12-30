import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import { getSeriesRuns } from '@/lib/runs/seriesRuns'
import {
  createSeriesLookup,
  getSeriesUnit,
} from '@/lib/series/seriesHeaderName'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getResources } from './chartMarks'
import {
  clip,
  compareRuns,
  getHighest,
  getPoints,
  getTrend,
  hasGaps,
  isAmountPerStep,
  isAtItsSide,
  isCircular,
  isSameText,
  isThinned,
  MORE_DIGITS,
  NO_LEVEL,
  sliceFrom,
  type ChartSummaryOptions,
  type Member,
  type ValueAt,
} from './chartSummary'
import { scanLevel } from './levelPassages'
import { createLegendLookup, getTimeStep } from './levelReport'
import { getLevelGroups } from './thresholdGroups'
import type { ThresholdLevel } from './thresholds'
import { getYScaleId, getYScales } from './yScales'

/** The highest value of a forecast from now on, for a label in the plot */
export interface HighestAhead extends ValueAt {
  /** That of the first mark of the series */
  id: string
  yScale: string
  digits: number
  /**
   * - `about`: not all time steps are there, so there can be a higher value
   * - `rising`: the last value, after which it goes on to rise
   */
  kind: 'highest' | 'about' | 'rising'
}

export interface HighestAheadOptions extends Omit<
  ChartSummaryOptions,
  'loadedPeriod' | 'now'
> {
  now: number
}

const MAX_LABELS = 2

/** How a word for low or high water starts, as "laagwater", and whole words */
const LOW = {
  starts: ['low', 'dry', 'drought', 'laag', 'lage', 'droog', 'niedrig', 'min'],
  words: ['nw', 'mnw', 'nnw', 'lw', 'olr', 'olw', 'trocken', 'trockenheit'],
}
const HIGH = {
  starts: ['high', 'flood', 'upper', 'max', 'hoog', 'hoge', 'hoch', 'höchst'],
  words: ['hw', 'mhw', 'hhw'],
}

const hasWord = (text: string, { starts, words }: typeof LOW) =>
  text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .some(
      (word) =>
        words.includes(word) || starts.some((start) => word.startsWith(start)),
    )

/**
 * Whether a high value is no danger, as all levels are for low water. FEWS does
 * not say which are: their names or groups can, and else a series that stays
 * above all of them can be above levels for low water. When that is not clear
 * the highest value is not named.
 */
function hasOnlyLowLevels(
  levels: ThresholdLevel[],
  getGroupNames: (level: ThresholdLevel) => string[],
  lowest: number,
): boolean {
  return (
    levels.length > 0 &&
    levels.every((level) => {
      const texts = [level.name, ...getGroupNames(level)]
      if (texts.some((text) => hasWord(text, HIGH))) return false
      return level.value < lowest || texts.some((text) => hasWord(text, LOW))
    })
  )
}

/** The highest value of one series; undefined when it says little or misleads */
function findHighest(
  member: Member,
  data: NonNullable<Series['data']>,
  baseDigits: number,
  levels: ThresholdLevel[],
): Pick<HighestAhead, 'value' | 'time' | 'digits' | 'kind'> | undefined {
  const { scan } = member
  // A higher value can be missing
  if (hasGaps(member)) return undefined
  let digits = baseDigits
  if (isSameText(scan.min, scan.max, digits)) return undefined
  const isAbout = isThinned(member)
  const trend = getTrend(data, digits)
  // How high it gets after its last value is not known
  if (scan.endsAtMax && (isAbout || trend !== 'rising')) return undefined

  const { values } = getPoints(data)
  const highest = getHighest(values, scan, trend, digits)
  // It only falls from here: that is the value now, or at the edge of the view
  if (highest.time === scan.first) return undefined
  // "4.0" would be on a level of 4 that is not reached
  const most = digits + MORE_DIGITS
  while (digits < most && !isAtItsSide({ highest }, digits, levels)) digits++
  if (scan.endsAtMax) return { ...highest, digits, kind: 'rising' }
  return { ...highest, digits, kind: isAbout ? 'about' : 'highest' }
}

/** Not an ensemble, an area or bars: a line has one highest value */
const isLine = ({ type, visibleInPlot, dataResources }: ChartSeries) =>
  type === 'line' && visibleInPlot !== false && dataResources.length === 1

/**
 * The highest values from now on in the part of the period that is in view, by
 * the rules of the text about the chart. Of two series at most: those of the
 * current run come first, and then the highest ones of each axis.
 */
export function getHighestAhead(options: HighestAheadOptions): HighestAhead[] {
  const { config, resources, view, now, levels } = options
  const yScales = getYScales(config.yAxis)
  const findLegendItem = createLegendLookup(options.legendItems, config)
  const groups = getLevelGroups(levels, resources)
  const getGroupNames = ({ id }: ThresholdLevel) =>
    (groups.get(id) ?? []).map(({ name }) => name)
  const runs = getSeriesRuns(
    config.series,
    createSeriesLookup(resources),
    options.runs ?? [],
    options.forecastLegend,
  )
  const seen = new Set<string>()

  const found = config.series.flatMap((item, index) => {
    if (!isLine(item) || findLegendItem(item)?.hidden) return []
    const [key] = item.dataResources
    if (options.getLoadState(key) !== 'loaded') return []
    const yScale = getYScaleId(item, yScales)
    const kind = yScales.find(({ id }) => id === yScale)?.axis.kind ?? 'value'
    // The same values are drawn twice
    if (kind !== 'value' || seen.has(`${yScale} ${key}`)) return []
    seen.add(`${yScale} ${key}`)

    const [loaded, ...others] = getResources(key, resources)
    if (!loaded?.data || loaded.ensemble || others.length > 0) return []
    const series = view ? clip(loaded, view) : loaded
    const data = sliceFrom(series.data ?? [], now)
    const scan = scanLevel(data, NO_LEVEL)
    if (!scan) return []
    const run: DisplayRun | undefined = runs[index]?.run
    const unit = getSeriesUnit(item, resources)
    const step = getTimeStep(series)
    const member: Member = {
      item,
      series: { ...series, data } as Series,
      scan,
      step,
      run,
    }
    if (isCircular(item, unit, series) || isAmountPerStep(member, unit))
      return []

    const ownLevels = levels.filter(({ scaleId }) => scaleId === yScale)
    if (hasOnlyLowLevels(ownLevels, getGroupNames, scan.min)) return []
    const digits = options.getDigits(item.options.y.axisIndex)
    const highest = findHighest(member, data, digits, ownLevels)
    if (!highest) return []
    return [{ ...highest, id: `${index}:${item.id}`, yScale, run }]
  })

  const runsInOrder = [...new Set(found.flatMap(({ run }) => run ?? []))].sort(
    compareRuns,
  )
  const getPlace = ({ run }: (typeof found)[number]) =>
    run ? runsInOrder.indexOf(run) : 0
  /** The number of others of its run and its axis that get higher */
  const getRank = (one: (typeof found)[number]) =>
    found.filter(
      (other) =>
        getPlace(other) === getPlace(one) &&
        other.yScale === one.yScale &&
        other.value > one.value,
    ).length
  return found
    .toSorted((a, b) => getPlace(a) - getPlace(b) || getRank(a) - getRank(b))
    .slice(0, MAX_LABELS)
    .map(({ run: _run, ...highest }) => highest)
}
