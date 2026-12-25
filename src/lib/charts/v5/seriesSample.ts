import { isReliableData } from '@/lib/charts/dataFromResources'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'

/** What a series has at a time: a value, or only one before or after it */
export type SeriesSample =
  | { state: 'value'; value: number }
  | { state: 'ended'; time: number }
  | { state: 'notStarted'; time: number }
  | { state: 'missing' }

export const isValue = (
  event: SeriesData,
): event is SeriesData & { y: number } =>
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
export function getSeriesSample(
  data: SeriesData[],
  time: number,
): SeriesSample {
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
  if (!next) {
    return last
      ? { state: 'ended', time: Number(last.x) }
      : { state: 'missing' }
  }
  if (!last && Number(next.x) > time) {
    return { state: 'notStarted', time: Number(next.x) }
  }

  const step = getLocalStep(data, nextIndex)
  const isCurrent = (event: SeriesData) => {
    const distance = Math.abs(Number(event.x) - time)
    return distance === 0 || distance < step
  }
  const current = [next, last].find((event) => event && isCurrent(event))
  return current
    ? { state: 'value', value: Number(current.y) }
    : { state: 'missing' }
}
