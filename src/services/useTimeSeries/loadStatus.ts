import {
  computed,
  ref,
  shallowRef,
  toValue,
  triggerRef,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'
import {
  usePiTimeSeries,
  type PiTimeSeriesEntry,
  type PiTimeSeriesQueryOptions,
  type PiTimeSeriesRequest,
  type UsePiTimeSeriesReturn,
} from '@deltares/fews-web-oc-composables'
import type { TimeSeriesResponse } from '@deltares/fews-pi-requests'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'

/** Changes exactly when `usePiTimeSeries` asks another URL for a request */
function getRequestSignature(
  request: PiTimeSeriesRequest,
  query: PiTimeSeriesQueryOptions,
): string {
  // The URL has whole seconds
  const toSeconds = (date?: Date | null) =>
    date && Math.floor(date.getTime() / 1000)
  return JSON.stringify([
    'relativeUrl' in request ? request.relativeUrl : request.filter,
    toSeconds(query.startTime),
    toSeconds(query.endTime),
    !!query.thinning,
    !!query.convertDatum,
    !!query.useDisplayUnits,
    !!query.onlyHeaders,
  ])
}

/**
 * Tells which requests are pending or failed, and loads failed ones again.
 *
 * `usePiTimeSeries` keeps the previous response of a request when its URL
 * changes, so this remembers for which URL each response and error was.
 *
 * It can only load all its requests, so failed ones are loaded by a second
 * instance.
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

  const signatures = computed(() => {
    const options = toValue(query) ?? {}
    return new Map(
      requests.value.map((request) => [
        request.key,
        getRequestSignature(request, options),
      ]),
    )
  })

  // The URL that each response and error was for. A response and an error stay
  // the same object while they are loaded again.
  const responseSignatures = shallowRef(new WeakMap<object, string>())
  const failures = shallowRef(new Map<string, string>())
  const recordedErrors = new WeakSet<Error>()
  // Responses of the second instance, which stay when it loads other requests
  const recovered = shallowRef(new Map<string, TimeSeriesResponse>())

  function recordResponses(responses: [string, TimeSeriesResponse][]) {
    for (const [key, response] of responses) {
      const signature = signatures.value.get(key)
      if (signature === undefined || responseSignatures.value.has(response)) {
        continue
      }
      responseSignatures.value.set(response, signature)
      triggerRef(responseSignatures)
      const remaining = new Map(failures.value)
      if (remaining.delete(key)) failures.value = remaining
    }
  }

  function recordErrors(entries: Record<string, PiTimeSeriesEntry>) {
    for (const [key, { error }] of Object.entries(entries)) {
      const signature = signatures.value.get(key)
      if (signature === undefined || !error || recordedErrors.has(error)) {
        continue
      }
      recordedErrors.add(error)
      failures.value = new Map(failures.value).set(key, signature)
    }
  }

  for (const source of [main, retried]) {
    watch(() => Object.entries(source.responses.value), recordResponses, {
      flush: 'sync',
      immediate: true,
    })
    watch(source.entries, recordErrors, { flush: 'sync', immediate: true })
  }

  watch(
    () => Object.entries(retried.responses.value),
    (responses) => {
      const next = new Map(recovered.value)
      for (const [key, response] of responses) {
        if (retriedKeys.value.includes(key)) next.set(key, response)
      }
      recovered.value = next
    },
    { flush: 'sync' },
  )

  watch(
    () => JSON.stringify([...signatures.value]),
    () => {
      retriedKeys.value = []
      recovered.value = new Map()
    },
  )

  const keys = computed(() => requests.value.map(({ key }) => key))

  const isForCurrentUrl = (
    key: string,
    response: TimeSeriesResponse | undefined,
  ) =>
    !!response &&
    responseSignatures.value.get(response) === signatures.value.get(key)

  /** The response of the current URL, or else the previous one */
  function getResponse(key: string) {
    const response = main.responses.value[key]
    if (isForCurrentUrl(key, response)) return response
    const retriedResponse = recovered.value.get(key)
    if (isForCurrentUrl(key, retriedResponse)) return retriedResponse
    return response ?? retriedResponse
  }

  const isCurrent = (key: string) => isForCurrentUrl(key, getResponse(key))

  // A failed refresh of the same URL keeps its response
  const failedKeys = computed(() =>
    keys.value.filter(
      (key) =>
        !isCurrent(key) &&
        failures.value.get(key) === signatures.value.get(key),
    ),
  )

  // While another URL is loading the previous response stays visible
  const responses = computed(() => {
    const result: Record<string, TimeSeriesResponse> = {}
    for (const key of keys.value) {
      const response = getResponse(key)
      if (response && !failedKeys.value.includes(key)) result[key] = response
    }
    return result
  })

  const isLoading = (entry: PiTimeSeriesEntry | undefined) =>
    !!entry && (entry.loading || entry.refreshing)

  function retry(failed: string[]) {
    // Keys that are still loading stay, or their request would be cancelled
    const busy = retriedKeys.value.filter((key) =>
      isLoading(retried.entries.value[key]),
    )
    const next = [...new Set([...busy, ...failed])]
    const isSame =
      next.length === retriedKeys.value.length &&
      next.every((key) => retriedKeys.value.includes(key))
    if (isSame) {
      void retried.fetch()
    } else {
      retriedKeys.value = next
    }
  }

  const status = computed<SeriesLoadStatus>(() => ({
    keys: keys.value,
    pendingKeys: keys.value.filter(
      (key) => !isCurrent(key) && !failedKeys.value.includes(key),
    ),
    failedKeys: failedKeys.value,
    retryingKeys: failedKeys.value.filter(
      (key) =>
        isLoading(main.entries.value[key]) ||
        isLoading(retried.entries.value[key]),
    ),
    refreshing: main.refreshing.value,
    retry,
  }))

  return { status, responses }
}
