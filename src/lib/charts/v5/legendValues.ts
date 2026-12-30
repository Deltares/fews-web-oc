import type { CrossSectionSample } from '@deltares/fews-web-oc-charts'
import { bisector, extent, max, min, precisionFixed } from 'd3'
import { isValue } from '@/lib/charts/dataFromResources'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { findBarRow, type BarRows } from './barRows'
import { findCurrentEvent } from './currentEvent'
import type { MarkSource } from './chartMarks'

/** What a series has at the selected time */
export type LegendValue =
  | {
      state: 'value'
      text: string
      /** With all decimals, as in the tooltip; only of a value in the data */
      fullText?: string
      /** Of the value, when it is of another minute than the one asked for */
      time?: number
      /**
       * Without a chosen time the text says of which time it is: now, or its own
       * `time` in this format
       */
      says?: 'now' | 'time' | 'shortDateTime'
    }
  | { state: 'ended'; time: number }
  | { state: 'notStarted'; time: number }
  | { state: 'missing' }

export interface LegendValueContext {
  time: number
  /**
   * What the plot has at that time, by mark id: the visible lines and points.
   * Without it the values are looked up in the data, also the range of an area
   * and of an ensemble.
   */
  samples?: ReadonlyMap<string | undefined, CrossSectionSample>
  getSource: (markId: string) => MarkSource | undefined
  /** The bars that are drawn for a mark; undefined for another mark */
  getBars: (markId: string) => BarRows | undefined
  getDigits: (axisIndex: number) => number
  /** Without decimals as many as the number has; else as in the data */
  formatNumber?: (value: number, digits?: number) => string
}

const MISSING: LegendValue = { state: 'missing' }

const formatPlain = (value: number, digits?: number) =>
  digits === undefined ? `${value}` : value.toFixed(digits)

/** Between the values of the marks of one item */
const SEPARATOR = ' / '
/** Between the lowest and the highest value of an area or an ensemble */
const RANGE = ' – '

/** The decimals of a value label: a hundredth of the visible range */
export function getValueDigits([start, end]: readonly [number, number]) {
  const step = Math.abs(end - start) / 100
  return step > 0 ? Math.max(0, Math.min(15, precisionFixed(step))) : 2
}

/** The values of a series by itself, not of a band or of an ensemble */
function getSingleData(source: MarkSource | undefined) {
  if (source?.resources.length !== 1) return undefined
  const [resource] = source.resources
  return resource.ensemble ? undefined : resource.data
}

interface Extent {
  min: number
  max: number
  /** The times of the first and last value; undefined without values */
  first?: number
  last?: number
}

const extents = new WeakMap<SeriesData[], Extent>()

function getExtent(data: SeriesData[]): Extent {
  let known = extents.get(data)
  if (!known) {
    known = { min: Infinity, max: -Infinity }
    for (const event of data) {
      if (!isValue(event)) continue
      known.min = Math.min(known.min, event.y)
      known.max = Math.max(known.max, event.y)
      known.first ??= Number(event.x)
      known.last = Number(event.x)
    }
    extents.set(data, known)
  }
  return known
}

const { center } = bisector<SeriesData, number>((event) => Number(event.x))

/**
 * The state at a time from the first and last time with a value: none before
 * and after those, else that of `getValue`
 */
function getStateBetween(
  time: number,
  first: number | undefined,
  last: number | undefined,
  getValue: () => LegendValue | undefined,
): LegendValue | undefined {
  if (first === undefined || last === undefined) return { state: 'missing' }
  if (time < first) return { state: 'notStarted', time: first }
  if (time > last) return { state: 'ended', time: last }
  return getValue()
}

const MINUTE = 60_000

/** The time of a value, when it reads differently from the time asked for */
const getOwnTime = (ownTime: number, time: number) =>
  Math.floor(ownTime / MINUTE) === Math.floor(time / MINUTE)
    ? {}
    : { time: ownTime }

/** The value of the bar that is drawn at the selected time */
function getBarValue(
  bars: BarRows,
  time: number,
  digits: number,
): LegendValue | undefined {
  const row = findBarRow(bars, time)
  const y = row === undefined ? Number.NaN : bars.y[row]
  if (row !== undefined && Number.isFinite(y)) {
    return {
      state: 'value',
      text: y.toFixed(digits),
      fullText: `${y}`,
      ...getOwnTime(bars.x[row], time),
    }
  }
  const first = bars.y.findIndex(Number.isFinite)
  const last = bars.y.findLastIndex(Number.isFinite)
  return getStateBetween(time, bars.x[first], bars.x[last], () => ({
    state: 'missing',
  }))
}

/**
 * Why an area between two series or an ensemble has no value. With values it
 * has nothing to show, as it has not one value.
 */
function getSpreadState(
  source: MarkSource,
  time: number,
): LegendValue | undefined {
  const data = getLoadedData(source)
  if (data.length === 0) return undefined
  const all = data.map(getExtent)
  return getStateBetween(
    time,
    min(all, ({ first }) => first),
    max(all, ({ last }) => last),
    () =>
      data.some((events) => {
        const event = events[center(events, time)]
        return event && isValue(event)
      })
        ? undefined
        : { state: 'missing' },
  )
}

const getLoadedData = ({ resources }: MarkSource) =>
  resources.flatMap(({ data }) => (data ? [data] : []))

/** The value in the data, or the lowest and highest one of several */
function getDataValue(
  source: MarkSource,
  time: number,
  digits: number,
  formatNumber = formatPlain,
): LegendValue | undefined {
  const data = getLoadedData(source)
  if (data.length === 0) return undefined
  const current = data.flatMap((events) => {
    const { first = Infinity, last = -Infinity } = getExtent(events)
    if (time < first || time > last) return []
    return findCurrentEvent(events, time) ?? []
  })
  const [low, high] = extent(current, ({ y }) => y)
  // An area is only drawn where both of its sides have a value
  const isPart = !source.resources[0].ensemble && current.length < data.length
  if (low === undefined || isPart) {
    return getSpreadState(source, time) ?? MISSING
  }
  const toText = (format: (value: number) => string) =>
    [...new Set([low, high].map(format))].join(RANGE)
  return {
    state: 'value',
    text: toText((value) => formatNumber(value, digits)),
    fullText: toText((value) => formatNumber(value)),
    // The tooltip has no time for the values of several series either
    ...(data.length === 1 && getOwnTime(Number(current[0].x), time)),
  }
}

function toLegendValue({
  state,
  x,
  y,
  value,
}: CrossSectionSample): LegendValue {
  if (state === 'value') return { state, text: value ?? `${y}` }
  return state === 'gap' || x === undefined
    ? { state: 'missing' }
    : { state, time: x }
}

function getMarkValue(
  markId: string,
  context: LegendValueContext,
): LegendValue | undefined {
  const { time, samples } = context
  const sample = samples?.get(markId)
  if (sample) return toLegendValue(sample)
  const source = context.getSource(markId)
  // The plot says nothing about a hidden line
  if (!source || (samples && source.isLine)) return undefined
  const digits = context.getDigits(source.item.options.y.axisIndex)
  const bars = context.getBars(markId)
  if (bars) {
    const value = getBarValue(bars, time, digits)
    // At the selected time all values have the decimals of the labels
    return samples && value?.state === 'value'
      ? { state: 'value', text: value.text }
      : value
  }
  return samples
    ? getSpreadState(source, time)
    : getDataValue(source, time, digits, context.formatNumber)
}

/** The value of a legend item, which can be for more than one mark */
export function getLegendValue(
  markIds: string[],
  context: LegendValueContext,
): LegendValue | undefined {
  const values = markIds.flatMap((id) => getMarkValue(id, context) ?? [])
  const found = values.filter((value) => value.state === 'value')
  if (found.length > 0) {
    const join = (texts: string[]) => [...new Set(texts)].join(SEPARATOR)
    const times = new Set(found.map(({ time }) => time))
    const [time] = times
    return {
      state: 'value',
      text: join(found.map(({ text }) => text)),
      ...(found.some(({ fullText }) => fullText !== undefined) && {
        fullText: join(found.map(({ text, fullText = text }) => fullText)),
      }),
      ...(times.size === 1 && time !== undefined && { time }),
    }
  }
  const getTimes = (state: 'ended' | 'notStarted') =>
    values.flatMap((value) => (value.state === state ? [value.time] : []))
  const ends = getTimes('ended')
  if (ends.length > 0 && ends.length === values.length) {
    return { state: 'ended', time: Math.max(...ends) }
  }
  const starts = getTimes('notStarted')
  if (starts.length > 0 && starts.length === values.length) {
    return { state: 'notStarted', time: Math.min(...starts) }
  }
  return values[0] && { state: 'missing' }
}

/** Any number in between has as many digits at most */
function getWidestTexts(
  data: SeriesData[][],
  digits: number,
  formatNumber = formatPlain,
): string[] {
  const all = data.map(getExtent)
  const lowest = Math.min(...all.map((values) => values.min))
  const highest = Math.max(...all.map((values) => values.max))
  if (!Number.isFinite(lowest)) return []
  const texts = [lowest, highest].map((value) =>
    formatNumber(value, digits).replaceAll(/\d/g, '0'),
  )
  return [...new Set(texts)]
}

/** What is drawn to keep room for a value: the widest text of each part */
export type ValueRoom = string[][]

/**
 * The room for any value a legend item can have, so the legend keeps its size
 * when the selected time changes. Each part has the texts of which the widest
 * counts; no parts for an item without values.
 */
export function getValueRoom(
  markIds: string[],
  {
    getSource,
    getDigits,
    formatNumber,
  }: Pick<LegendValueContext, 'getSource' | 'getDigits' | 'formatNumber'>,
  hasRanges = false,
): ValueRoom {
  const parts = new Map<SeriesData[], string[]>()
  for (const id of markIds) {
    const source = getSource(id)
    if (!source) continue
    const single = getSingleData(source)
    const loaded = getLoadedData(source)
    const data = single ?? loaded[0]
    if (!data) continue
    const digits = getDigits(source.item.options.y.axisIndex)
    const texts = getWidestTexts(
      single ? [single] : loaded,
      digits,
      formatNumber,
    )
    if (single) {
      parts.set(data, [...new Set(['–', ...texts])])
    } else {
      // At the selected time an area and an ensemble only say that there is no
      // value
      const ranges = hasRanges
        ? texts.flatMap((low) => texts.map((high) => `${low}${RANGE}${high}`))
        : []
      parts.set(data, ['–', ...ranges])
    }
  }
  return [...parts.values()].flatMap((texts, index) =>
    index > 0 ? [[SEPARATOR], texts] : [texts],
  )
}
