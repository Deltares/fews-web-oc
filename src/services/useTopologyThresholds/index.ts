import {
  usePiTopologyThresholds,
  type UsePiTopologyThresholdsOptions,
  type UsePiTopologyThresholdsReturn,
} from '@deltares/fews-web-oc-composables'
import { computed, ref, shallowRef, toValue, watch } from 'vue'

/**
 * `loading` and `failed`: there is no answer for what is asked. `ready`: the
 * data is an answer of FEWS, which may be out of date (see `stale`).
 */
export type ThresholdsStatus = 'loading' | 'failed' | 'ready'

/**
 * `usePiTopologyThresholds` with the WebOC refresh policies, and the state that
 * tells an answer apart from no answer.
 */
export function useTopologyThresholds(
  filter: UsePiTopologyThresholdsOptions['filter'],
) {
  const request: UsePiTopologyThresholdsReturn = usePiTopologyThresholds({
    filter,
    // No `onInterval`: the system tick already sets the pace
    refresh: { policies: ['onSystemTick', 'onVisibilityResume', 'manual'] },
  })
  const { thresholds, loading, error, hasLoaded } = request

  const filterKey = computed(() => JSON.stringify(toValue(filter)))
  // The last request of this filter failed. `error` is not enough: it is
  // cleared as soon as the next attempt starts.
  const failed = ref(false)
  // Not `lastRefreshAt`: that is also set for a request that was replaced, and
  // it is kept when the filter changes
  const answer = shallowRef<{ key: string; at: Date }>()

  watch(filterKey, () => (failed.value = false), { flush: 'sync' })
  watch(error, (value) => {
    if (value) failed.value = true
  })
  // Every successful answer is a new array; a reset is one without `hasLoaded`
  watch(thresholds, () => {
    if (!hasLoaded.value) return
    failed.value = false
    answer.value = { key: filterKey.value, at: new Date() }
  })

  const status = computed<ThresholdsStatus>(() => {
    if (hasLoaded.value) return 'ready'
    return failed.value && !loading.value ? 'failed' : 'loading'
  })
  /** There is data, but the last refresh of it failed */
  const stale = computed(() => hasLoaded.value && failed.value)
  /** When FEWS last answered what is asked now */
  const checkedAt = computed(() =>
    answer.value?.key === filterKey.value ? answer.value.at : undefined,
  )

  function retry() {
    // The failure is in `error`
    void request.fetch().catch(() => {})
  }

  return { ...request, status, stale, checkedAt, retry }
}
