import { precisionFixed } from 'd3'
import { isReliableData } from '@/lib/charts/dataFromResources'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import type { MarkSource } from './chartMarks'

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

/** The usual time between the values around an index, also in a gap */
function getLocalStep(data: SeriesData[], index: number): number {
  const steps: number[] = []
  const from = Math.max(1, index - 4)
  for (let i = from; i <= index + 4 && i < data.length; i++) {
    const step = Number(data[i].x) - Number(data[i - 1].x)
    if (step > 0) steps.push(step)
  }
  steps.sort((a, b) => a - b)
  return steps[Math.floor((steps.length - 1) / 2)] ?? 0
}

/**
 * What a series has at a time, by the same rule as the markers in the plot:
 * the first value from then on, else the last one before, less than a step
 * away. Before its first and after its last value a series has none.
 */
function getSample(data: SeriesData[], time: number) {
  let last: SeriesData | undefined
  let nextIndex = -1
  for (const [index, event] of data.entries()) {
    if (!isValue(event)) continue
    if (Number(event.x) >= time) {
      nextIndex = index
      break
    }
    last = event
  }
  const next = data[nextIndex]
  if (!next) return { last }
  if (!last && Number(next.x) > time) return { next }

  const step = getLocalStep(data, nextIndex)
  const isCurrent = (event: SeriesData) => {
    const distance = Math.abs(Number(event.x) - time)
    return distance === 0 || distance < step
  }
  return { current: [next, last].find((event) => event && isCurrent(event)) }
}

function getMarkValue(
  markId: string,
  { time, getSource, getDigits }: LegendValueContext,
): LegendValue | undefined {
  const source = getSource(markId)
  const data = getSingleData(source)
  if (!source || !data) return undefined
  const { current, last, next } = getSample(data, time)
  if (current) {
    const digits = getDigits(source.item.options.y.axisIndex)
    return { state: 'value', text: Number(current.y).toFixed(digits) }
  }
  if (last) return { state: 'ended', time: Number(last.x) }
  if (next) return { state: 'notStarted', time: Number(next.x) }
  return { state: 'missing' }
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
    return { state: 'value', text: [...new Set(texts)].join(' / ') }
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

/**
 * The number of characters of the longest value a legend item can have, so
 * the legend keeps its size when the selected time changes. 0 without values.
 */
export function getLongestValueLength(
  markIds: string[],
  { getSource, getDigits }: Pick<LegendValueContext, 'getSource' | 'getDigits'>,
): number {
  const lengths = new Map<SeriesData[], number>()
  for (const id of markIds) {
    const source = getSource(id)
    const data = getSingleData(source)
    if (!source || !data) continue
    const digits = getDigits(source.item.options.y.axisIndex)
    const [min, max] = getExtent(data)
    lengths.set(
      data,
      // At least the dash of a series without a value
      min > max
        ? 1
        : Math.max(min.toFixed(digits).length, max.toFixed(digits).length),
    )
  }
  const separators = Math.max(0, lengths.size - 1) * 3
  return [...lengths.values()].reduce((sum, length) => sum + length, separators)
}
