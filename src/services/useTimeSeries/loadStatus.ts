import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import {
  usePiTimeSeries,
  type PiTimeSeriesQueryOptions,
  type PiTimeSeriesRequest,
  type UsePiTimeSeriesReturn,
} from '@deltares/fews-web-oc-composables'
import type { MaybeRefOrGetter } from 'vue'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'

/**
 * Tells which requests are pending or failed, and loads failed ones again.
 * `usePiTimeSeries` can only load all its requests, so those are loaded by a
 * second instance, until the main one succeeds.
 */
export function useLoadStatus(
  requests: ComputedRef<PiTimeSeriesRequest[]>,
  query: MaybeRefOrGetter<PiTimeSeriesQueryOptions>,
  enabled: Ref<boolean>,
  main: Pick<UsePiTimeSeriesReturn, 'entries' | 'responses' | 'refreshing'>,
) {
  const retriedKeys = ref<string[]>([])
  const retried = usePiTimeSeries({
    requests: computed(() =>
      requests.value.filter(({ key }) => retriedKeys.value.includes(key)),
    ),
    query,
    enabled,
    refresh: { policies: [], immediate: false },
  })

  watch(main.responses, (responses) => {
    if (retriedKeys.value.some((key) => responses[key])) {
      retriedKeys.value = retriedKeys.value.filter((key) => !responses[key])
    }
  })

  const responses = computed(() => ({
    ...retried.responses.value,
    ...main.responses.value,
  }))

  const keys = computed(() => requests.value.map(({ key }) => key))

  // A failed request stays failed while it is loaded again, so a message does
  // not disappear on each refresh
  const failedKeys = computed<string[]>((previous) =>
    keys.value.filter((key) => {
      if (responses.value[key]) return false
      const entries = [main.entries.value[key], retried.entries.value[key]]
      if (entries.some((entry) => entry?.error)) return true
      return !!previous?.includes(key) && entries.some((e) => e?.loading)
    }),
  )

  function retry(failed: string[]) {
    const added = failed.filter((key) => !retriedKeys.value.includes(key))
    if (added.length > 0) {
      retriedKeys.value = [...retriedKeys.value, ...added]
    } else {
      void retried.fetch()
    }
  }

  const status = computed<SeriesLoadStatus>(() => ({
    keys: keys.value,
    pendingKeys: keys.value.filter(
      (key) => !responses.value[key] && !failedKeys.value.includes(key),
    ),
    failedKeys: failedKeys.value,
    retryingKeys: failedKeys.value.filter(
      (key) =>
        main.entries.value[key]?.loading || retried.entries.value[key]?.loading,
    ),
    refreshing: main.refreshing.value,
    retry,
  }))

  return { status, responses }
}
