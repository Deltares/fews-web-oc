import { precisionFixed } from 'd3'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import type { MarkSource } from './chartMarks'
import { getSeriesSample, isValue } from './seriesSample'

/** What a series has at the selected time */
export type LegendValue =
  | { state: 'value'; text: string }
  | { state: 'ended'; time: number }
  | { state: 'notStarted'; time: number }
  | { state: 'missing' }

export interface LegendValueContext {
  time: number
  getSource: (markId: string) => MarkSource | undefined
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

function getMarkValue(
  markId: string,
  { time, getSource, getDigits }: LegendValueContext,
): LegendValue | undefined {
  const source = getSource(markId)
  const data = getSingleData(source)
  if (!source || !data) return undefined
  const sample = getSeriesSample(data, time)
  if (sample.state !== 'value') return sample
  const digits = getDigits(source.item.options.y.axisIndex)
  return { state: 'value', text: sample.value.toFixed(digits) }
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

const extents = new WeakMap<SeriesData[], [number, number]>()

function getExtent(data: SeriesData[]): [number, number] {
  let extent = extents.get(data)
  if (!extent) {
    extent = data
      .filter(isValue)
      .reduce<[number, number]>(
        ([min, max], { y }) => [Math.min(min, y), Math.max(max, y)],
        [Infinity, -Infinity],
      )
    extents.set(data, extent)
  }
  return extent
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
    if (!source || !data) continue
    const digits = getDigits(source.item.options.y.axisIndex)
    const extent = getExtent(data)
    const texts = extent.every(Number.isFinite)
      ? // Any number in between has as many digits at most
        extent.map((value) => value.toFixed(digits).replaceAll(/\d/g, '0'))
      : []
    parts.set(data, [...new Set(['–', ...texts])])
  }
  return [...parts.values()].flatMap((texts, index) =>
    index > 0 ? [[SEPARATOR], texts] : [texts],
  )
}
