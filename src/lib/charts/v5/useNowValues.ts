import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { getMarkUnit } from './chartMarks'
import type { ChartLegendModel } from './legend'
import type { LoadState } from './levelReport'
import {
  getValueRoom,
  type LegendValue,
  type LegendValueContext,
} from './legendValues'
import { getNowValue } from './nowValues'

export interface NowValuesOptions extends Pick<
  LegendValueContext,
  'getSource' | 'getBars' | 'getDigits'
> {
  legend: () => ChartLegendModel
  /** In milliseconds; undefined when the legend has other values, or none */
  now: () => number | undefined
  getLoadState: (requestKey: string) => LoadState
}

/** A value of a legend entry, and the widest texts it can get */
export interface NowValue {
  value: Extract<LegendValue, { state: 'value' }>
  widest: string[]
}

/** The most decimals that a number of FEWS can have */
const ALL_DIGITS = 15

/** A number as the axes of a chart write it */
export function useNumberFormat() {
  const { n } = useI18n()
  return (value: number, digits?: number) =>
    n(value, {
      minimumFractionDigits: digits ?? 0,
      maximumFractionDigits: digits ?? ALL_DIGITS,
    })
}

/** By legend item, what it has now; undefined while that is not shown */
export function useNowValues(options: NowValuesOptions) {
  const { d } = useDisplayDateFormat()
  const formatNumber = useNumberFormat()

  return computed(() => {
    const now = options.now()
    if (now === undefined) return undefined
    const context = {
      now,
      getSource: options.getSource,
      getBars: options.getBars,
      getDigits: options.getDigits,
      getUnit: (id: string) => getMarkUnit(options.getSource(id)),
      formatNumber,
      isLoaded: ({ item }: { item: { dataResources: string[] } }) =>
        item.dataResources.every(
          (key) => options.getLoadState(key) === 'loaded',
        ),
      isSameDay: (a: number, b: number) => d(a, 'date') === d(b, 'date'),
    }
    const result = new Map<string, NowValue>()
    for (const { id, markIds, hidden } of options.legend().items) {
      // The plot does not say what a hidden series has
      if (hidden || markIds.length === 0) continue
      const value = getNowValue(markIds, context)
      if (value?.state !== 'value') continue
      result.set(id, {
        value,
        widest: getWidest(getValueRoom(markIds, context, true)),
      })
    }
    return result
  })
}

/** Each text that the parts of a value can make together */
function getWidest(room: string[][]): string[] {
  return room
    .map((texts) => (texts.length > 1 ? texts.filter((x) => x !== '–') : texts))
    .reduce(
      (starts, texts) =>
        starts.flatMap((start) => texts.map((text) => start + text)),
      [''],
    )
}
