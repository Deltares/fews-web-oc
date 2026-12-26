/**
 * The thresholds of a filter with the state that tells an answer apart from no
 * answer. Its own request and not `usePiTopologyThresholds`: that reads an
 * answer without the list of nodes as an empty list.
 */
import {
  DocumentFormat,
  PiWebserviceProvider,
  type TopologyThresholdFilter,
  type TopologyThresholdNode,
} from '@deltares/fews-pi-requests'
import {
  useHostWebserviceContext,
  useRefreshCoordinator,
} from '@deltares/fews-web-oc-composables'
import { computed, onScopeDispose, ref, shallowRef, toValue, watch } from 'vue'

/**
 * `idle`: nothing is asked, so no answer will come either.
 * `loading` and `failed`: there is no answer for what is asked. `ready`: the
 * data is an answer of FEWS, which may be out of date (see `stale`).
 */
export type ThresholdsStatus = 'idle' | 'loading' | 'failed' | 'ready'

export function useTopologyThresholds(
  filter: () => TopologyThresholdFilter | undefined,
) {
  const webservice = useHostWebserviceContext()
  const key = computed(() => {
    const value = toValue(filter)
    return value && JSON.stringify(value)
  })

  const answer = shallowRef<{ nodes: TopologyThresholdNode[]; at: Date }>()
  // The last request of this filter failed. It stays so while the next one is
  // under way, so what is on screen does not flicker.
  const failed = ref(false)
  const retrying = ref(false)
  let controller: AbortController | undefined
  let pending: Promise<void> | undefined

  async function request(current: string, signal: AbortSignal) {
    try {
      const provider = new PiWebserviceProvider(webservice.getBaseUrl(), {
        transformRequestFn: async (request) => {
          const headers = new Headers(request.headers)
          const authorization = await webservice.getAuthorizationHeaders()
          authorization.forEach((value, name) => headers.set(name, value))
          return new Request(request, { headers, signal })
        },
      })
      const response = await provider.getTopologyThresholds({
        ...(JSON.parse(current) as TopologyThresholdFilter),
        documentFormat: DocumentFormat.PI_JSON,
      })
      if (signal.aborted) return
      // Only an empty list says that there is nothing to report
      failed.value = !Array.isArray(response.topologyNodes)
      if (!failed.value) {
        answer.value = { nodes: response.topologyNodes!, at: new Date() }
      }
    } catch {
      if (!signal.aborted) failed.value = true
    }
  }

  /** One request at a time for the current filter */
  function load(): Promise<void> {
    const current = key.value
    if (current === undefined) return Promise.resolve()
    if (pending) return pending
    const own = new AbortController()
    controller = own
    pending = request(current, own.signal).finally(() => {
      if (controller === own) pending = undefined
    })
    return pending
  }

  function cancel() {
    controller?.abort()
    controller = undefined
    pending = undefined
  }

  // Nothing of an earlier filter is kept
  watch(
    key,
    () => {
      cancel()
      answer.value = undefined
      failed.value = false
      retrying.value = false
      void load()
    },
    { flush: 'sync', immediate: true },
  )
  // No `onInterval`: the system tick already sets the pace
  useRefreshCoordinator(load, {
    policies: ['onSystemTick', 'onVisibilityResume'],
  })
  onScopeDispose(cancel)

  const status = computed<ThresholdsStatus>(() => {
    if (key.value === undefined) return 'idle'
    if (answer.value) return 'ready'
    return failed.value ? 'failed' : 'loading'
  })

  function retry() {
    retrying.value = true
    const own = load()
    void own.finally(() => (retrying.value = false))
  }

  return {
    thresholds: computed(() => answer.value?.nodes ?? []),
    status,
    /** There is data, but the last refresh of it failed */
    stale: computed(() => !!answer.value && failed.value),
    /** When FEWS last answered what is asked now */
    checkedAt: computed(() => answer.value?.at),
    /** A request the user asked for is under way */
    retrying,
    retry,
  }
}
