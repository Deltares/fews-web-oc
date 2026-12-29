import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getStyledRunKeys, type DisplayRun } from '@/lib/runs/displayRuns'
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
}

const isDrawn = (item: ChartSeries) =>
  item.visibleInPlot !== false && item.type !== 'dummy'

const isSolid = (dash: unknown) => !dash || dash === 'none' || dash === '0'

/** What is asked of a series for each pair that it is in */
interface SeriesFacts {
  /** The times of the values, in order */
  times: number[]
  place: string | undefined
  version: string
}
const factsOfSeries = new WeakMap<Series, SeriesFacts>()

function getFacts(series: Series): SeriesFacts {
  const known = factsOfSeries.get(series)
  if (known) return known
  const { data = [], header } = series
  const facts = {
    times: data
      .filter(({ x, y }) => x !== null && y !== null && Number.isFinite(y))
      .map(({ x }) => Number(x)),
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

  const learn = (isOne: boolean, span: number) => {
    const versions: KnownPair['versions'] = [a.version, b.version]
    knownPairs.set(key, { keys, versions, isOneLine: isOne, span })
    return isOne
  }
  if (getItemPlace(items[0], getSeries) !== getItemPlace(items[1], getSeries))
    return learn(false, Infinity)
  if (a.times.length === 0 || b.times.length === 0)
    return known?.isOneLine ?? true
  const span =
    Math.max(a.times.at(-1)!, b.times.at(-1)!) -
    Math.min(a.times[0], b.times[0])
  if (known && span < known.span) return known.isOneLine
  return learn(follow(a.times, b.times, items[0].type), span)
}

/**
 * The lines of one run in a chart, each with its series: a hindcast and a
 * forecast of the same location and parameter are one line.
 */
export function groupRunLines(
  items: readonly ChartSeries[],
  getSeries: SeriesLookup,
  knownPairs: KnownPairs = new Map(),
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
        isOneLine([other, item], getSeries, knownPairs),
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
 * chart in which each run has one line; else the lines keep the colors of their
 * series. With one run the same charts.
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
      ),
    )
    const hasRunColors = linesOfRun.every((lines) => lines.length <= 1)
    const lineOf = new Map<ChartSeries, string>()
    for (const [run, lines] of linesOfRun.entries())
      for (const [index, items] of lines.entries())
        for (const item of items) lineOf.set(item, `${run}:${index}`)

    const styled = chart.series.map((item): ChartSeries => {
      const key = keyOf.get(item)
      if (key === undefined) return item
      const number = numbers.get(key)!
      const own = hasRunColors ? undefined : item.ownStyle
      const colored = own ? { ...item, ...own } : item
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
