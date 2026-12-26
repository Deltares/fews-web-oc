import { shallowReactive, watch } from 'vue'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { LoadState } from './levelReport'

/**
 * Whether the values that are there for a request are those of the period that
 * is asked. While another period loads the earlier values stay, which say
 * nothing about the rest of the new period. While the same period loads again
 * they are still right, also when that fails.
 */
export function useLoadedPeriods(
  getStatus: () => SeriesLoadStatus | undefined,
  getPeriod: () => [Date, Date] | undefined,
) {
  const getKey = () =>
    JSON.stringify(getPeriod()?.map((date) => date.getTime())) ?? ''
  /** By the series that a request asks: the period of its last answer */
  const loaded = shallowReactive(new Map<string, string>())

  watch(
    [getStatus, getKey] as const,
    ([status, period]) => {
      if (!status) return
      const used = new Set(Object.values(status.dataKeys))
      for (const dataKey of loaded.keys()) {
        if (!used.has(dataKey)) loaded.delete(dataKey)
      }
      for (const key of status.keys) {
        if (status.pendingKeys.includes(key)) continue
        if (status.failedKeys.includes(key)) continue
        loaded.set(status.dataKeys[key] ?? key, period)
      }
    },
    { immediate: true },
  )

  return (requestKey: string): LoadState => {
    const status = getStatus()
    // Without a status nothing is known to be loading
    if (!status?.keys.includes(requestKey)) return 'loaded'
    const dataKey = status.dataKeys[requestKey] ?? requestKey
    const isPending = status.pendingKeys.includes(requestKey)
    const isFailed = status.failedKeys.includes(requestKey)
    if (!isPending && !isFailed) return 'loaded'
    if (loaded.get(dataKey) === getKey()) return 'loaded'
    return isFailed ? 'failed' : 'loading'
  }
}
