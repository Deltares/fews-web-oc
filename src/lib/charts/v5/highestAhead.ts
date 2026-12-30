import { isValue } from '@/lib/charts/dataFromResources'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getLegendRunIndexes, getRunIndex } from '@/lib/runs/displayRuns'
import { getSeriesRuns, type SeriesRun } from '@/lib/runs/seriesRuns'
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

/** Of which values a highest value is, to know later if it still is */
interface Origin {
  /** The key of the run of its series */
  run?: string
  /** In the header of the values */
  forecastDate?: number
  values: SeriesData[]
  /** The end of the whole period */
  end: number
}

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
  /**
   * False for one that is only remembered: the values that are there now do not
   * have its time, or are not yet those of the whole period
   */
  isShown: boolean
  origin: Origin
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
  /** The end of the whole period, in milliseconds */
  end: number
}

const MAX_LABELS = 2
/** A period that moves with the time ends somewhat later all the time */
const MOST_LATER = 3_600_000

/** How words for low water start, without accents; " " is the start of a word */
const LOW_WATER = [
  ' low water',
  ' lowwater',
  ' low flow',
  ' low discharge',
  ' drought',
  'laagwater',
  ' laag water',
  ' lage waterstand',
  ' lage afvoer',
  ' droogte',
  'niedrigwasser',
  ' niedriger wasser',
  ' niedrigabfluss',
  'trockenheit',
  ' durre',
  ' etiage',
  ' basses eaux',
  ' secheresse',
  ' estiaje',
  ' sequia',
]
/** Only as a whole name: "Low-lying area" and "Lage kade" are places */
const LOW_NAMES = new Set('low laag niedrig nw mnw nnw lw olr olw'.split(' '))
const HIGH_WORDS = ['high', 'flood', 'upper', 'max', 'hoog', 'hoge', 'hoch']

/** Its words in lower case and without accents, each after a space */
const toWords = (text: string) =>
  text
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((word) => word !== '')
    .map((word) => ` ${word}`)
    .join('')

/** Whether the name of a level or of its group says that it is for low water */
function saysLowWater(text: string): boolean {
  const all = toWords(text)
  return (
    LOW_NAMES.has(text.trim().toLowerCase()) ||
    LOW_WATER.some((words) => all.includes(words))
  )
}

function saysHigh(text: string): boolean {
  const all = toWords(text)
  return HIGH_WORDS.some((word) => all.includes(` ${word}`))
}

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
      return texts.some(saysLowWater) && !texts.some(saysHigh)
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

/**
 * By series. Undefined for one that is not of a forecast as far as known, and
 * unknown for one without values that say so.
 */
function getForecasts(
  { config, resources, forecastLegend, getLoadState, now }: HighestAheadOptions,
  seriesRuns: (SeriesRun | undefined)[],
): (Forecast | 'unknown' | undefined)[] {
  const getSeries = createSeriesLookup(resources)
  const legendIndexes = getLegendRunIndexes(forecastLegend)
  const getValues = (item: ChartSeries) =>
    item.dataResources
      .flatMap((key) => getResources(key, resources))
      .flatMap(({ data }) => (data?.length ? [data] : []))
  /** The import of measurements is a task run as well */
  const isOfBefore = (item: ChartSeries, values: SeriesData[][]) =>
    values.length > 0 &&
    item.dataResources.every((key) => getLoadState(key) === 'loaded') &&
    values.every((data) => Number(data.at(-1)!.x) <= now)
  return config.series.map((item, place) => {
    const seriesRun = seriesRuns[place]
    const date = getSeries(item)?.header.forecastDate?.getTime()
    const index = seriesRun?.run?.index ?? getRunIndex(item, legendIndexes)
    const values = getValues(item)
    if (index === undefined && isOfBefore(item, values)) return undefined
    if (seriesRun) {
      const { key, run } = seriesRun
      const t0 = run?.t0.getTime() ?? date
      return { key, isRun: true, index, t0, isCurrent: run?.isCurrent }
    }
    if (date !== undefined)
      return { key: `T0 ${date}`, isRun: false, index, t0: date }
    const hasNone = values.length === 0 && item.dataResources.length > 0
    return hasNone && item.type !== 'dummy' ? 'unknown' : undefined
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
 * Whether the values that are there now are of the same forecast as the ones of
 * a remembered result. Without a forecast date any other values can be of
 * another one.
 */
const isSameForecast = (before: Origin, now: Omit<Origin, 'end'>) =>
  before.run === now.run &&
  before.forecastDate === now.forecastDate &&
  (now.forecastDate !== undefined || before.values === now.values)

/** Whether it is the highest value of a period that ends then as well */
const isOfPeriod = ({ time, origin }: HighestAhead, end: number) =>
  time <= end && end - origin.end <= MOST_LATER

/**
 * What the values that are there now say about a highest value from before
 * zooming in: that it is there, that it is not, or nothing, as they are of
 * another time.
 */
function checkHighest(
  { value, time }: ValueAt,
  data: SeriesData[],
): 'there' | 'other' | 'unknown' {
  const scan = scanLevel(data, NO_LEVEL)
  if (scan && scan.max > value && !isSameValue(scan.max, value)) return 'other'
  const event = data.find(({ x }) => Number(x) === time)
  if (event)
    return isValue(event) && isSameValue(event.y, value) ? 'there' : 'other'
  const isAround = scan !== undefined && time >= scan.first && time <= scan.last
  return isAround ? 'other' : 'unknown'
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
 *   are there do not say what the highest one of the whole period is. It is
 *   dropped when they are of another run or forecast date.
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
  const seriesRuns = getSeriesRuns(
    config.series,
    createSeriesLookup(resources),
    options.runs ?? [],
    options.forecastLegend,
  )
  const forecasts = getForecasts(options, seriesRuns)
  const knownForecasts = forecasts.filter(
    (forecast) => forecast !== undefined && forecast !== 'unknown',
  )
  const currentKeys = getCurrentKeys(knownForecasts)
  // The one without values can be the forecast, and the others for reference
  const isUnclear = options.isWhole && forecasts.includes('unknown')
  function isCurrent(index: number) {
    if (knownForecasts.length === 0) return !isUnclear
    const forecast = forecasts[index]
    return typeof forecast === 'object' && currentKeys.has(forecast.key)
  }
  const seen = new Set<string>()

  type Own = Pick<
    HighestAhead,
    'value' | 'time' | 'kind' | 'isShown' | 'origin'
  >

  function getRemembered(id: string, request: string, run?: string) {
    const before = known.find((one) => one.id === id && one.request === request)
    if (!before || before.time < now || !isOfPeriod(before, options.end))
      return undefined
    const [series] = getResources(request, resources)
    if (!series) return { ...before, isShown: false }
    const values = series.data ?? []
    const forecastDate = series.header.forecastDate?.getTime()
    if (!isSameForecast(before.origin, { run, forecastDate, values }))
      return undefined
    const found = checkHighest(before, sliceFrom(values, now))
    if (found === 'other') return undefined
    // Those of a shorter period say nothing about the rest of the whole one
    return { ...before, isShown: found === 'there' && !options.isWhole }
  }

  function getOwn(
    item: ChartSeries,
    index: number,
    id: string,
    digits: number,
  ): Own | undefined {
    const [request] = item.dataResources
    const run = seriesRuns[index]?.key
    if (!options.isWhole || options.getLoadState(request) !== 'loaded')
      return getRemembered(id, request, run)
    const found = getMember(item, options)
    if (!found) return undefined
    const { member, data, all } = found
    const highest = findHighest(member, data, all, now, digits)
    const forecastDate = member.series.header.forecastDate?.getTime()
    const origin = { run, forecastDate, values: all, end: options.end }
    return highest && { ...highest, isShown: true, origin }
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
    const highest = getOwn(item, index, id, baseDigits)
    if (!highest) return []
    const digits = getDigitsBeside(highest, baseDigits, ownLevels)
    return [{ ...highest, id, request, yScale, digits }]
  })

  /** The number of others of its axis that get higher */
  const getRank = (one: HighestAhead) =>
    found.filter(
      (other) => other.yScale === one.yScale && other.value > one.value,
    ).length
  return found.toSorted((a, b) => getRank(a) - getRank(b)).slice(0, MAX_LABELS)
}
