import type { CrossSectionSample } from '@deltares/fews-web-oc-charts'
import { bisector, max, min, precisionFixed } from 'd3'
import { isReliableData } from '@/lib/charts/dataFromResources'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { findBarRow, type BarRows } from './barRows'
import type { MarkSource } from './chartMarks'

/** What a series has at the selected time */
export type LegendValue =
  | { state: 'value'; text: string }
  | { state: 'ended'; time: number }
  | { state: 'notStarted'; time: number }
  | { state: 'missing' }

export interface LegendValueContext {
  time: number
  /** What the plot has at that time, by mark id: the visible lines and points */
  samples: ReadonlyMap<string | undefined, CrossSectionSample>
  getSource: (markId: string) => MarkSource | undefined
  /** The bars that are drawn for a mark; undefined for another mark */
  getBars: (markId: string) => BarRows | undefined
  getDigits: (axisIndex: number) => number
}

/** Between the values of the marks of one item */
const SEPARATOR = ' / '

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

const isValue = (event: SeriesData): event is SeriesData & { y: number } =>
  event.x !== null &&
  event.y !== null &&
  Number.isFinite(event.y) &&
  isReliableData(event)

interface Extent {
  min: number
  max: number
  /** The times of the first and last value; undefined without values */
  first?: number
  last?: number
}

const extents = new WeakMap<SeriesData[], Extent>()

function getExtent(data: SeriesData[]): Extent {
  let extent = extents.get(data)
  if (!extent) {
    extent = { min: Infinity, max: -Infinity }
    for (const event of data) {
      if (!isValue(event)) continue
      extent.min = Math.min(extent.min, event.y)
      extent.max = Math.max(extent.max, event.y)
      extent.first ??= Number(event.x)
      extent.last = Number(event.x)
    }
    extents.set(data, extent)
  }
  return extent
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

/** The value of the bar that is drawn at the selected time */
function getBarValue(
  bars: BarRows,
  time: number,
  digits: number,
): LegendValue | undefined {
  const row = findBarRow(bars, time)
  const y = row === undefined ? Number.NaN : bars.y[row]
  if (Number.isFinite(y)) return { state: 'value', text: y.toFixed(digits) }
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
  { resources }: MarkSource,
  time: number,
): LegendValue | undefined {
  const data = resources.flatMap((resource) =>
    resource.data ? [resource.data] : [],
  )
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
  const sample = context.samples.get(markId)
  if (sample) return toLegendValue(sample)
  const source = context.getSource(markId)
  // The plot says nothing about a hidden line
  if (!source || source.isLine) return undefined
  const bars = context.getBars(markId)
  return bars
    ? getBarValue(
        bars,
        context.time,
        context.getDigits(source.item.options.y.axisIndex),
      )
    : getSpreadState(source, context.time)
}

/** The value of a legend item, which can be for more than one mark */
export function getLegendValue(
  markIds: string[],
  context: LegendValueContext,
): LegendValue | undefined {
  const values = markIds.flatMap((id) => getMarkValue(id, context) ?? [])
  const texts = values.flatMap((value) =>
    value.state === 'value' ? [value.text] : [],
  )
  if (texts.length > 0) {
    return { state: 'value', text: [...new Set(texts)].join(SEPARATOR) }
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

/** What is drawn to keep room for a value: the widest text of each part */
export type ValueRoom = string[][]

/**
 * The room for any value a legend item can have, so the legend keeps its size
 * when the selected time changes. Each part has the texts of which the widest
 * counts; no parts for an item without values.
 */
export function getValueRoom(
  markIds: string[],
  { getSource, getDigits }: Pick<LegendValueContext, 'getSource' | 'getDigits'>,
): ValueRoom {
  const parts = new Map<SeriesData[], string[]>()
  for (const id of markIds) {
    const source = getSource(id)
    const data = getSingleData(source)
    if (!source || !data) {
      // An area and an ensemble only say that there is no value
      const [resource] = source?.resources ?? []
      if (resource?.data) parts.set(resource.data, ['–'])
      continue
    }
    const digits = getDigits(source.item.options.y.axisIndex)
    const extent = getExtent(data)
    const texts = Number.isFinite(extent.min)
      ? // Any number in between has as many digits at most
        [extent.min, extent.max].map((value) =>
          value.toFixed(digits).replaceAll(/\d/g, '0'),
        )
      : []
    parts.set(data, [...new Set(['–', ...texts])])
  }
  return [...parts.values()].flatMap((texts, index) =>
    index > 0 ? [[SEPARATOR], texts] : [texts],
  )
}
