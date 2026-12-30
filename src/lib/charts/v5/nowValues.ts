import type { MarkSource } from './chartMarks'
import { isAmountPerStep, NOW_DISTANCE } from './chartSummary'
import {
  getLegendValue,
  type LegendValue,
  type LegendValueContext,
} from './legendValues'

export interface NowValueContext extends Omit<
  LegendValueContext,
  'time' | 'samples'
> {
  /** In milliseconds */
  now: number
  getUnit: (markId: string) => string
  /** Whether the last value that is there is the last one of the period */
  isLoaded: (source: MarkSource) => boolean
  isSameDay: (time: number, now: number) => boolean
}

type FoundValue = Extract<LegendValue, { state: 'value' }>

/** Not of bars and other amounts of a time step, which are not of a moment */
const isOfMoment = (source: MarkSource, unit: string) =>
  source.item.type !== 'bar' &&
  source.resources.every(
    (series) => !isAmountPerStep({ item: source.item, series }, unit),
  )

/**
 * What a legend item has without a chosen time: its value now, or the last one
 * before now. A value of another time says so, and undefined says nothing: for
 * values that are missing, that start later, or of which the time is not clear.
 */
export function getNowValue(
  markIds: string[],
  { now, getUnit, isLoaded, isSameDay, ...context }: NowValueContext,
): LegendValue | undefined {
  const isEachOfMoment = markIds.every((id) => {
    const source = context.getSource(id)
    return source && isOfMoment(source, getUnit(id))
  })
  if (!isEachOfMoment) return undefined

  const getValue = (id: string, time: number) =>
    getLegendValue([id], { ...context, time })
  const sayOwnTime = (value: FoundValue, time: number): LegendValue => ({
    ...value,
    time,
    says: isSameDay(time, now) ? 'time' : 'shortDateTime',
  })

  const values = markIds.flatMap((id) => getValue(id, now) ?? [])
  const found = values.filter((value) => value.state === 'value')
  if (found.length > 0) {
    const isNear = ({ time = now }: FoundValue) =>
      Math.abs(time - now) <= NOW_DISTANCE
    if (found.every(isNear)) {
      const value = getLegendValue(markIds, { ...context, time: now })
      return value?.state === 'value' ? { ...value, says: 'now' } : undefined
    }
    const [first] = found
    const isOne = found.every(
      ({ time, text }) => time === first.time && text === first.text,
    )
    return isOne ? sayOwnTime(first, first.time!) : undefined
  }

  const ends = values.flatMap((value) =>
    value.state === 'ended' ? [value.time] : [],
  )
  // While another period loads there can be later values
  const isAllLoaded = markIds.every((id) => isLoaded(context.getSource(id)!))
  if (ends.length === 0 || !isAllLoaded) return undefined
  const end = Math.max(...ends)
  const last = getLegendValue(markIds, { ...context, time: end })
  return last?.state === 'value' ? sayOwnTime(last, end) : undefined
}
