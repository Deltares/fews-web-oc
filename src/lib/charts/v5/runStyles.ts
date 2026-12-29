import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import {
  getNameWithoutRun,
  getStyledRunKeys,
  type DisplayRun,
} from '@/lib/runs/displayRuns'
import { getSeriesRuns } from '@/lib/runs/seriesRuns'
import {
  createSeriesLookup,
  getSeriesName,
  type SeriesLookup,
} from '@/lib/series/seriesHeaderName'
import { getSeriesPlace } from '@/lib/timeseries/seriesIdentity'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getRunPattern } from './runPattern'

export interface RunStyleOptions {
  charts: readonly ChartConfig[]
  runs: readonly DisplayRun[]
  forecastLegend?: string
  resources: Record<string, Series>
  /** "28 Dec, 00:00", or "What-if 28 Dec, 00:00" */
  getRunLabel: (run: DisplayRun) => string
  /**
   * Kept by the caller, as a zoom can leave out the values that say what is one
   * line, and colors must not change by a zoom.
   */
  knownPairs: KnownPairs
}

/** What two series of a run are, by what the display says of both */
export type KnownPairs = Map<string, KnownPair>

interface KnownPair {
  /** The keys of the two series */
  keys: string[]
  /** Of which series this is known: another run can have the same request */
  versions: [string, string]
  isOneLine: boolean
  /** The time that both cover together: more says more */
  span: number
  /** Only known of the time up to this one: values after it say more */
  until: number
}

const isDrawn = (item: ChartSeries) =>
  item.visibleInPlot !== false && item.type !== 'dummy'

const isSolid = (dash: unknown) => !dash || dash === 'none' || dash === '0'

/** What is asked of a series for each pair that it is in */
interface SeriesFacts {
  /** The times of the values, in order */
  times: number[]
  /** By time */
  values: Map<number, number>
  t0: number | undefined
  place: string | undefined
  version: string
}
const factsOfSeries = new WeakMap<Series, SeriesFacts>()

function getFacts(series: Series): SeriesFacts {
  const known = factsOfSeries.get(series)
  if (known) return known
  const { data = [], header } = series
  const values = new Map(
    data.flatMap(({ x, y }): [number, number][] =>
      x !== null && y !== null && Number.isFinite(y) ? [[Number(x), y]] : [],
    ),
  )
  const facts = {
    times: [...values.keys()],
    values,
    t0: header?.forecastDate?.getTime(),
    place: getSeriesPlace(header),
    version: JSON.stringify([
      header?.identity,
      header?.forecastDate?.getTime(),
    ]),
  }
  factsOfSeries.set(series, facts)
  return facts
}

/** A hindcast can have a value or two in the time of its forecast */
const MAX_SHARED_PART = 0.1
const MAX_SHARED_VALUES = 2

/** One ends where the other starts, as a hindcast and its forecast */
function follow(a: number[], b: number[], type: ChartSeries['type']): boolean {
  const [first, second] = [a, b].toSorted(
    (one, other) => one[0] - other[0] || one.at(-1)! - other.at(-1)!,
  )
  const [start, end] = [second[0], second.at(-1)!]
  const firstEnd = first.at(-1)!
  const shared = Math.min(firstEnd, end) - start
  const shortest = Math.min(firstEnd - first[0], end - start)
  if (shared <= Math.max(0, shortest * MAX_SHARED_PART)) return true
  // That can be a large part of a short period. Not for bars: of equal values in
  // one place only one is drawn, so the bars of a series could be gone
  return (
    type === 'line' &&
    firstEnd < end &&
    first.filter((time) => time > start).length <= MAX_SHARED_VALUES &&
    // With the one at the start
    second.filter((time) => time <= firstEnd).length <= MAX_SHARED_VALUES + 1
  )
}

/** FEWS has values of single precision, so of about 7 digits */
const isEqual = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-6 * Math.max(Math.abs(a), Math.abs(b))

/**
 * Whether one stops at T0 and the other has the same history and goes on, as a
 * hindcast and a forecast with its history. Undefined when these values do not
 * say it, as those of a period before T0.
 */
function hasEqualHistory(
  a: SeriesFacts,
  b: SeriesFacts,
  t0s: number[],
): boolean | undefined {
  const [short, long] = [a, b].toSorted(
    (one, other) => one.times.at(-1)! - other.times.at(-1)!,
  )
  let equal = 0
  for (const [time, value] of short.values) {
    const other = long.values.get(time)
    if (other === undefined) continue
    if (!isEqual(value, other)) return false
    equal++
  }
  // A few can be equal by chance, as of two series with other times
  if (equal <= MAX_SHARED_VALUES + 1) return undefined

  const end = short.times.at(-1)!
  const last = long.times.at(-1)!
  const isFew = (times: number[], from: number, to: number) =>
    times.filter((time) => time > from && time <= to).length <=
    MAX_SHARED_VALUES
  const stopsAt = (t0: number) =>
    last > Math.max(end, t0) &&
    isFew(short.times, t0, end) &&
    isFew(long.times, end, t0)
  if (t0s.some(stopsAt)) return true
  // Two models that are both dry or flat go on after T0
  const goOn = t0s.length > 0 && t0s.every((t0) => !isFew(short.times, t0, end))
  return goOn ? false : undefined
}

/** What a loaded series says something about */
export const getItemPlace = (item: ChartSeries, getSeries: SeriesLookup) => {
  const series = getSeries(item)
  return (
    (series && getFacts(series).place) ??
    JSON.stringify([item.locationId, item.options?.y?.axisIndex])
  )
}

const getItemKey = ({
  dataResources,
  name,
  taskRunId,
  locationId,
}: ChartSeries) => JSON.stringify([dataResources, name, taskRunId, locationId])

/**
 * Whether two series are parts of one line. They are unless both are loaded and
 * say otherwise, so also while one of them loads or when it has failed.
 */
function isOneLine(
  items: [ChartSeries, ChartSeries],
  getSeries: SeriesLookup,
  knownPairs: KnownPairs,
  runT0: Date | undefined,
): boolean {
  const keys = items.map(getItemKey)
  const key = keys.join('\n')
  const [a, b] = items.map((item) => {
    const series = getSeries(item)
    return series && getFacts(series)
  })
  const found = knownPairs.get(key)
  const isSame = [a, b].every(
    (facts, index) => !facts || facts.version === found?.versions[index],
  )
  const known = isSame ? found : undefined
  if (!a || !b) return known?.isOneLine ?? true

  const learn = (isOne: boolean, span: number, until = Infinity) => {
    const versions: KnownPair['versions'] = [a.version, b.version]
    knownPairs.set(key, { keys, versions, isOneLine: isOne, span, until })
    return isOne
  }
  if (getItemPlace(items[0], getSeries) !== getItemPlace(items[1], getSeries))
    return learn(false, Infinity)
  if (a.times.length === 0 || b.times.length === 0)
    return known?.isOneLine ?? true
  const end = Math.max(a.times.at(-1)!, b.times.at(-1)!)
  const span = end - Math.min(a.times[0], b.times[0])
  if (known && span < known.span && end <= known.until) return known.isOneLine
  if (follow(a.times, b.times, items[0].type)) return learn(true, span)
  // Not for bars, for the same reason as in `follow`
  if (items[0].type !== 'line') return learn(false, span)
  // Its values can be of a newer run than the display was made with
  const t0s = [runT0?.getTime(), a.t0, b.t0].filter((t0) => t0 !== undefined)
  const isOne = hasEqualHistory(a, b, t0s)
  if (isOne !== undefined) return learn(isOne, span)
  if (known) return known.isOneLine
  const t0 = Math.max(...t0s)
  return learn(false, span, end <= t0 ? t0 : Infinity)
}

/**
 * The lines of one run in a chart, each with its series: a hindcast and a
 * forecast of the same location and parameter are one line, also when the
 * forecast has the values of the hindcast too.
 */
export function groupRunLines(
  items: readonly ChartSeries[],
  getSeries: SeriesLookup,
  knownPairs: KnownPairs = new Map(),
  runT0?: Date,
): ChartSeries[][] {
  const lines: ChartSeries[][] = []
  for (const item of items) {
    const line = lines.find((others) => {
      const [first] = others
      // A line and its points can be two series of the same values
      if (first.dataResources.join() === item.dataResources.join()) return true
      if (first.type !== item.type || !['line', 'bar'].includes(item.type))
        return false
      return others.every((other) =>
        isOneLine([other, item], getSeries, knownPairs, runT0),
      )
    })
    if (line) line.push(item)
    else lines.push([item])
  }
  return lines
}

function getStyle(
  { type, style }: ChartSeries,
  number: number,
): ChartSeries['style'] {
  // Bars of another run have a light fill, see `createBarMarks`
  if (type !== 'line') return style
  const { dash, minWidth, maxWidth = Infinity } = getRunPattern(number)
  const width = Number.parseFloat(String(style['stroke-width'] ?? '')) || 1
  // A dash of FEWS says something else than the run: the number tells that
  const isFree = isSolid(style['stroke-dasharray'])
  return {
    ...style,
    'stroke-width': `${isFree ? Math.min(Math.max(width, minWidth), maxWidth) : width}`,
    ...(dash && isFree ? { 'stroke-dasharray': dash } : {}),
  }
}

type Look = Pick<ChartSeries, 'style' | 'markerStyle'>

const withColor = <T extends ChartSeries['markerStyle']>(style: T, of: T) =>
  style && of
    ? {
        ...style,
        ...(of.stroke ? { stroke: of.stroke } : {}),
        ...(of.fill ? { fill: of.fill } : {}),
      }
    : style

/** The look of a series with the colors of another one of the same type */
const withColorsOf = ({ style, markerStyle }: Look, of: Look): Look => ({
  style: withColor(style, of.style),
  ...(markerStyle
    ? { markerStyle: withColor(markerStyle, of.markerStyle) }
    : {}),
})

/**
 * The same series of another run: with the same place in the display, by what is
 * known before it is loaded, and not of something else once both are.
 */
function findCounterpart(
  item: ChartSeries,
  ofRun: ChartSeries[],
  ofOther: ChartSeries[],
  getSeries: SeriesLookup,
  forecastLegend?: string,
): ChartSeries | undefined {
  const getPlace = (one: ChartSeries) => {
    const series = getSeries(one)
    return series && getFacts(series).place
  }
  const name = getNameWithoutRun(item, forecastLegend)
  const place = getPlace(item)
  const isSame = (other: ChartSeries) =>
    other.type === item.type &&
    other.locationId === item.locationId &&
    getNameWithoutRun(other, forecastLegend) === name &&
    (!place || (getPlace(other) ?? place) === place)
  // Several can have one name, in the same order in each run
  return ofOther.filter(isSame)[ofRun.filter(isSame).indexOf(item)]
}

/** The number of each run: that in the names of its series, or else its place */
function getRunNumbers(
  keys: string[],
  runOfKey: Map<string, DisplayRun>,
): Map<string, number> {
  const numbers = new Map<string, number>()
  for (const key of keys) {
    const index = runOfKey.get(key)?.index ?? /^\[(\d+)\]$/.exec(key)?.[1]
    if (index !== undefined) numbers.set(key, Number(index))
  }
  let next = 1
  for (const key of keys) {
    if (numbers.has(key)) continue
    while ([...numbers.values()].includes(next)) next++
    numbers.set(key, next)
  }
  return numbers
}

/**
 * What each run is called after the name of a series. Two runs never have the
 * same text: one with the same T0 also has its name, or else a number.
 */
function getRunLabels(
  keys: string[],
  runOfKey: Map<string, DisplayRun>,
  getRunLabel: RunStyleOptions['getRunLabel'],
): Map<string, string> {
  const labels = new Map<string, string>()
  for (const key of keys) {
    const run = runOfKey.get(key)
    if (run) labels.set(key, getRunLabel(run))
  }
  const isDouble = (key: string) =>
    [...labels].some(
      ([other, label]) => other !== key && label === labels.get(key),
    )
  // With a number the names of the series are different already
  const doubles = [...labels.keys()].filter(
    (key) => runOfKey.get(key)?.index === undefined && isDouble(key),
  )
  for (const key of doubles)
    labels.set(key, `${runOfKey.get(key)!.name} ${labels.get(key)}`.trim())
  for (const [place, key] of doubles.entries())
    if (isDouble(key)) labels.set(key, `${labels.get(key)} (${place + 1})`)
  return labels
}

/**
 * The charts of a display with several runs, in which each run can be told
 * from the others without its color: by the pattern of its lines, the number at
 * their end and its T0 in the legend. A run has a color of its own only in a
 * chart in which each run has one line; else a color is that of a series, which is
 * the one that it has in the first run. With one run the same charts.
 */
export function addRunStyles({
  charts,
  runs,
  forecastLegend,
  resources,
  getRunLabel,
  knownPairs,
}: RunStyleOptions): readonly ChartConfig[] {
  const all = charts.flatMap(({ series }) => series)
  const getSeries = createSeriesLookup(resources)
  const keyOf = new Map<ChartSeries, string>()
  const runOfKey = new Map<string, DisplayRun>()
  const found = getSeriesRuns(all, getSeries, runs, forecastLegend)
  const styledKeys = getStyledRunKeys(all, forecastLegend)
  for (const [index, { key, run } = {}] of found.entries()) {
    if (key === undefined || styledKeys[index] === undefined) continue
    keyOf.set(all[index], key)
    if (run) runOfKey.set(key, run)
  }
  const keys = [...new Set(keyOf.values())]
  if (keys.length < 2) return charts

  const present = new Set(all.map(getItemKey))
  for (const [pair, { keys: ofPair }] of knownPairs)
    if (!ofPair.every((key) => present.has(key))) knownPairs.delete(pair)

  const numbers = getRunNumbers(keys, runOfKey)
  const labels = getRunLabels(keys, runOfKey, getRunLabel)

  return charts.map((chart) => {
    const linesOfRun = keys.map((key) =>
      groupRunLines(
        chart.series.filter((item) => isDrawn(item) && keyOf.get(item) === key),
        getSeries,
        knownPairs,
        runOfKey.get(key)?.t0,
      ),
    )
    const hasRunColors = linesOfRun.every((lines) => lines.length <= 1)
    const lineOf = new Map<ChartSeries, string>()
    for (const [run, lines] of linesOfRun.entries())
      for (const [index, items] of lines.entries())
        for (const item of items) lineOf.set(item, `${run}:${index}`)

    const [firstKey] = keys
      .filter((_, run) => linesOfRun[run].length > 0)
      .toSorted((a, b) => numbers.get(a)! - numbers.get(b)!)
    const getOfRun = (key: string | undefined) =>
      chart.series.filter((item) => keyOf.get(item) === key)
    const first = getOfRun(firstKey)
    /** The colors of its series and not of its run */
    const getSeriesLook = (item: ChartSeries, key: string): Look => {
      const own = item.ownStyle ?? item
      const counterpart =
        key !== firstKey &&
        findCounterpart(item, getOfRun(key), first, getSeries, forecastLegend)
      return counterpart
        ? withColorsOf(own, counterpart.ownStyle ?? counterpart)
        : own
    }

    const styled = chart.series.map((item): ChartSeries => {
      const key = keyOf.get(item)
      if (key === undefined) return item
      const number = numbers.get(key)!
      const colored = hasRunColors
        ? item
        : { ...item, ...getSeriesLook(item, key) }
      return {
        ...colored,
        style: getStyle(colored, number),
        runLabel: labels.get(key),
        // Only a number that is also in the run line and the legend
        ...(runOfKey.get(key)?.index === undefined && !key.startsWith('[')
          ? {}
          : { runLine: { text: `[${number}]`, line: lineOf.get(item) ?? '' } }),
      }
    })
    return {
      ...chart,
      series: withUniqueNames(styled, keyOf, chart, getSeries),
    }
  })
}

/** Series with one name are one entry of the legend, so not those of two runs */
function withUniqueNames(
  styled: ChartSeries[],
  keyOf: Map<ChartSeries, string>,
  chart: ChartConfig,
  getSeries: SeriesLookup,
): ChartSeries[] {
  const runsOfName = new Map<string, string[]>()
  return styled.map((item, index) => {
    const key = keyOf.get(chart.series[index])
    if (key === undefined || item.visibleInLegend === false) return item
    const name = `${getSeriesName(item, getSeries)}\n${item.runLabel ?? ''}`
    const known = runsOfName.get(name) ?? []
    if (!known.includes(key)) known.push(key)
    runsOfName.set(name, known)
    const place = known.indexOf(key) + 1
    if (place === 1) return item
    return {
      ...item,
      runLabel: [item.runLabel, `(${place})`].filter(Boolean).join(' '),
    }
  })
}
