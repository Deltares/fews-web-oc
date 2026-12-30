import { isValue } from '@/lib/charts/dataFromResources'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getLegendRunIndexes, getRunIndex } from '@/lib/runs/displayRuns'
import { getSeriesRuns } from '@/lib/runs/seriesRuns'
import {
  createSeriesLookup,
  getSeriesUnit,
} from '@/lib/series/seriesHeaderName'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { getResources } from './chartMarks'
import {
  getHighest,
  getTrend,
  getPoints,
  getUsualStep,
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
import { createLegendLookup, getLongestStep, getTimeStep } from './levelReport'
import { isSameValue, getLevelGroups } from './thresholdGroups'
import type { ThresholdLevel } from './thresholds'
import { getYScaleId, getYScales } from './yScales'

/** The highest value of a forecast from now on, for a label in the plot */
export interface HighestAhead extends ValueAt {
  /** That of the first mark of the series */
  id: string
  /** The request of its values */
  request: string
  yScale: string
  digits: number
  /**
   * - `about`: some time steps are not there, so there can be a higher value
   * - `rising`: the last value, after which it goes on to rise
   */
  kind: 'highest' | 'about' | 'rising'
}

export interface HighestAheadOptions extends Omit<
  ChartSummaryOptions,
  'loadedPeriod' | 'now' | 'view'
> {
  now: number
  /**
   * The values that are asked go on from now to the end of the whole period. Not
   * after zooming in, as then only those in view are asked again.
   */
  isWhole: boolean
}

const MAX_LABELS = 2

/** How a word for low or high water starts, as "laagwater", and whole words */
const LOW = {
  starts: ['drought', 'laag', 'droog', 'niedrig', 'minim', 'lowwater'],
  words: [
    ...['low', 'lower', 'lowest', 'dry', 'min', 'lage', 'lagere', 'laagste'],
    ...['nw', 'mnw', 'nnw', 'lw', 'olr', 'olw', 'trocken', 'trockenheit'],
  ],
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
 * not say which are, so only when the names or the groups of all of them do: in
 * a flood a series can be above every level.
 */
function hasOnlyLowLevels(
  levels: ThresholdLevel[],
  getGroupNames: (level: ThresholdLevel) => string[],
): boolean {
  return (
    levels.length > 0 &&
    levels.every((level) => {
      const texts = [level.name, ...getGroupNames(level)]
      const says = (words: typeof LOW) =>
        texts.some((text) => hasWord(text, words))
      return says(LOW) && !says(HIGH)
    })
  )
}

/** What a series is a forecast of: a run, or else that of a forecast date */
interface Forecast {
  key: string
  isRun: boolean
  /** Of the run in the display: 1 is the newest one */
  index?: number
  t0?: number
  isCurrent?: boolean
}

/** By series; undefined for one that is not of a forecast, as far as known */
function getForecasts({
  config,
  resources,
  runs = [],
  forecastLegend,
  getLoadState,
  now,
}: HighestAheadOptions): (Forecast | undefined)[] {
  const getSeries = createSeriesLookup(resources)
  const legendIndexes = getLegendRunIndexes(forecastLegend)
  const seriesRuns = getSeriesRuns(
    config.series,
    getSeries,
    runs,
    forecastLegend,
  )
  /** The import of measurements is a task run as well */
  const isOfBefore = (item: ChartSeries) => {
    const all = item.dataResources.flatMap((key) =>
      getResources(key, resources),
    )
    const isLoaded = item.dataResources.every(
      (key) => getLoadState(key) === 'loaded',
    )
    const hasLater = all.some(({ data }) => Number(data?.at(-1)?.x) > now)
    return isLoaded && all.length > 0 && !hasLater
  }
  return config.series.map((item, place): Forecast | undefined => {
    const seriesRun = seriesRuns[place]
    const date = getSeries(item)?.header.forecastDate?.getTime()
    const index = seriesRun?.run?.index ?? getRunIndex(item, legendIndexes)
    if (index === undefined && isOfBefore(item)) return undefined
    if (!seriesRun)
      return date === undefined
        ? undefined
        : { key: `T0 ${date}`, isRun: false, index, t0: date }
    const { key, run } = seriesRun
    const t0 = run?.t0.getTime() ?? date
    return { key, isRun: true, index, t0, isCurrent: run?.isCurrent }
  })
}

/**
 * The runs of which the highest value is that of the forecast now: of several
 * models each can have one. None when the display only has older runs, or when it
 * is not known which one is the current run.
 */
function getCurrentKeys(forecasts: Forecast[]): Set<string> {
  const toKeys = (some: Forecast[]) => new Set(some.map(({ key }) => key))
  const current = forecasts.filter(({ isCurrent }) => isCurrent)
  if (current.length > 0) return toKeys(current)
  const possible = forecasts.filter(
    ({ isCurrent, index = 1 }) => isCurrent !== false && index === 1,
  )
  const first = possible.filter(({ isRun, index }) => isRun && index === 1)
  if (first.length > 0) return toKeys(first)
  const keys = toKeys(possible)
  if (keys.size < 2) return keys
  if (possible.some(({ t0 }) => t0 === undefined)) return new Set()
  const newest = Math.max(...possible.map(({ t0 }) => t0!))
  return toKeys(possible.filter(({ t0 }) => t0 === newest))
}

/** Values are missing right after now, or before the end of the forecast */
function missesEnds(member: Member, data: SeriesData[], now: number): boolean {
  const longest = getLongestStep(getUsualStep(member))
  return (
    !isValue(data[0]) ||
    !isValue(data.at(-1)!) ||
    member.scan.first - now > longest
  )
}

/**
 * Whether it comes to its first value from now on: not when it only falls from
 * now on, as then that is but the first value after now
 */
function isPeakAtStart(
  { value, time }: ValueAt,
  all: SeriesData[],
  now: number,
  digits: number,
): boolean {
  if (time <= now) return false
  const before = all.findLast(
    (event) => Number(event.x) < now && isValue(event),
  )
  return !before || (before.y! < value && !isSameText(before.y!, value, digits))
}

/** The highest value of one series; undefined when it says little or misleads */
function findHighest(
  member: Member,
  data: SeriesData[],
  all: SeriesData[],
  now: number,
  digits: number,
): Pick<HighestAhead, 'value' | 'time' | 'kind'> | undefined {
  const { scan } = member
  // A higher value can be missing
  if (hasGaps(member)) return undefined
  if (isSameText(scan.min, scan.max, digits)) return undefined
  const isAbout = isThinned(member) || missesEnds(member, data, now)
  const trend = getTrend(data, digits)
  // How high it gets after its last value is not known
  if (scan.endsAtMax && (isAbout || trend !== 'rising')) return undefined

  const highest = getHighest(getPoints(data).values, scan, trend, digits)
  const isStart = highest.time === scan.first
  if (isStart && !isPeakAtStart(highest, all, now, digits)) return undefined
  if (scan.endsAtMax) return { ...highest, kind: 'rising' }
  return { ...highest, kind: isAbout ? 'about' : 'highest' }
}

/**
 * Whether a highest value from before zooming in still is one, as far as the
 * values that are there now can tell
 */
function isStillHighest({ value, time }: ValueAt, data: SeriesData[]): boolean {
  const scan = scanLevel(data, NO_LEVEL)
  if (!scan) return true
  if (scan.max > value && !isSameValue(scan.max, value)) return false
  if (time < scan.first || time > scan.last) return true
  return data.some(
    (event) =>
      Number(event.x) === time && isValue(event) && isSameValue(event.y, value),
  )
}

/** "4.0" would be on a level of 4 that is not reached */
function getDigitsBeside(
  highest: ValueAt,
  digits: number,
  levels: ThresholdLevel[],
): number {
  const most = digits + MORE_DIGITS
  while (digits < most && !isAtItsSide({ highest }, digits, levels)) digits++
  return digits
}

/** Not an ensemble, an area or bars: a line has one highest value */
const isLine = ({ type, visibleInPlot, dataResources }: ChartSeries) =>
  type === 'line' && visibleInPlot !== false && dataResources.length === 1

/** The values of a line that can have a highest one; undefined for others */
function getMember(
  item: ChartSeries,
  { resources, now }: HighestAheadOptions,
): { member: Member; data: SeriesData[]; all: SeriesData[] } | undefined {
  const [series, ...others] = getResources(item.dataResources[0], resources)
  if (!series?.data || series.ensemble || others.length > 0) return undefined
  const data = sliceFrom(series.data, now)
  const scan = scanLevel(data, NO_LEVEL)
  if (!scan) return undefined
  const unit = getSeriesUnit(item, resources)
  const step = getTimeStep(series)
  const member: Member = {
    item,
    series: { ...series, data } as Series,
    scan,
    step,
  }
  if (isCircular(item, unit, series) || isAmountPerStep(member, unit))
    return undefined
  return { member, data, all: series.data }
}

/**
 * The highest values from now on, of the whole period and not only of the part
 * in view, by the rules of the text about the chart. Only of the current run
 * when there are runs, as an older one or a line for reference is not what is
 * expected now. Two at most: the highest ones of each axis.
 *
 * @param known - The result before this one: after zooming in, the values that
 *   are there do not say what the highest one of the whole period is.
 */
export function getHighestAhead(
  options: HighestAheadOptions,
  known: HighestAhead[] = [],
): HighestAhead[] {
  const { config, resources, now, levels } = options
  const yScales = getYScales(config.yAxis)
  const findLegendItem = createLegendLookup(options.legendItems, config)
  const groups = getLevelGroups(levels, resources)
  const getGroupNames = ({ id }: ThresholdLevel) =>
    (groups.get(id) ?? []).map(({ name }) => name)
  const forecasts = getForecasts(options)
  const hasForecasts = forecasts.some((forecast) => forecast !== undefined)
  const currentKeys = getCurrentKeys(
    forecasts.filter((forecast) => forecast !== undefined),
  )
  const isCurrent = (index: number) =>
    !hasForecasts || currentKeys.has(forecasts[index]?.key ?? '')
  const seen = new Set<string>()

  function getOwn(item: ChartSeries, id: string, digits: number) {
    const [request] = item.dataResources
    if (options.isWhole && options.getLoadState(request) === 'loaded') {
      const found = getMember(item, options)
      return (
        found && findHighest(found.member, found.data, found.all, now, digits)
      )
    }
    const before = known.find(
      (one) => one.id === id && one.request === request && one.time >= now,
    )
    const [series] = getResources(request, resources)
    const data = sliceFrom(series?.data ?? [], now)
    return before && isStillHighest(before, data) ? before : undefined
  }

  const found = config.series.flatMap((item, index): HighestAhead[] => {
    if (!isLine(item) || !isCurrent(index)) return []
    if (findLegendItem(item)?.hidden) return []
    const [request] = item.dataResources
    const yScale = getYScaleId(item, yScales)
    const kind = yScales.find(({ id }) => id === yScale)?.axis.kind ?? 'value'
    // The same values are drawn twice
    if (kind !== 'value' || seen.has(`${yScale} ${request}`)) return []
    seen.add(`${yScale} ${request}`)
    const ownLevels = levels.filter(({ scaleId }) => scaleId === yScale)
    if (hasOnlyLowLevels(ownLevels, getGroupNames)) return []

    const id = `${index}:${item.id}`
    const baseDigits = options.getDigits(item.options.y.axisIndex)
    const highest = getOwn(item, id, baseDigits)
    if (!highest) return []
    const digits = getDigitsBeside(highest, baseDigits, ownLevels)
    const { value, time } = highest
    return [{ id, request, yScale, value, time, digits, kind: highest.kind }]
  })

  /** The number of others of its axis that get higher */
  const getRank = (one: HighestAhead) =>
    found.filter(
      (other) => other.yScale === one.yScale && other.value > one.value,
    ).length
  return found.toSorted((a, b) => getRank(a) - getRank(b)).slice(0, MAX_LABELS)
}
