import { computed, toValue, type Ref } from 'vue'
import type { TimeSeriesResponse } from '@deltares/fews-pi-requests'
import type { UsePiTimeSeriesOptions } from '@deltares/fews-web-oc-composables'

/** The request key in a key of `useTimeSeries`, which tells the series too */
export const requestKeyOf = (key: string): string =>
  key.startsWith('[') ? JSON.parse(key)[0] : key

/**
 * A mocked `usePiTimeSeries` of responses by request key, which answers under
 * the keys it is asked
 */
export function answerKeys<T extends object>(
  options: UsePiTimeSeriesOptions,
  mocked: T & { responses: Ref<Record<string, TimeSeriesResponse>> },
) {
  const answered = computed(() =>
    Object.fromEntries(
      (toValue(options.requests) ?? []).flatMap(({ key }) => {
        const response = mocked.responses.value[requestKeyOf(key)]
        const entry = { response, loading: false, refreshing: false }
        return response && key.startsWith('[') ? [[key, entry]] : []
      }),
    ),
  )
  return { entries: answered, ...mocked }
}
