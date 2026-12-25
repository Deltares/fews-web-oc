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

/** What a request asks, split in which series and over which period */
interface RequestSignature {
  data: string
  /** Period and resolution; the same series can be asked over another one */
  period: string
}

const PERIOD_PARAMETERS = ['startTime', 'endTime', 'thinning']

function getRequestSignature(
  request: PiTimeSeriesRequest,
  query: PiTimeSeriesQueryOptions,
): RequestSignature {
  // The URL has whole seconds
  const toSeconds = (date?: Date | null) =>
    date && Math.floor(date.getTime() / 1000)
  const period: unknown[] = [
    toSeconds(query.startTime),
    toSeconds(query.endTime),
    !!query.thinning,
  ]
  let target: unknown
  if ('relativeUrl' in request) {
    const url = new URL(request.relativeUrl, 'http://fews.invalid/')
    for (const name of PERIOD_PARAMETERS) {
      period.push(url.searchParams.get(name))
      url.searchParams.delete(name)
    }
    url.searchParams.sort()
    target = url.pathname + url.search
  } else {
    const { startTime, endTime, thinning, ...filter } =
      request.filter as Record<string, unknown>
    period.push(startTime, endTime, thinning)
    target = filter
  }
  return {
    // These change the values themselves, so they are other data
    data: JSON.stringify([
      target,
      !!query.convertDatum,
      !!query.useDisplayUnits,
      !!query.onlyHeaders,
    ]),
    period: JSON.stringify(period),
  }
}

function isSameUrl(a?: RequestSignature, b?: RequestSignature): boolean {
  return !!a && a.data === b?.data && a.period === b?.period
}

interface LoadedResponse {
  response: TimeSeriesResponse
  signature: RequestSignature
}

/**
 * Tells which requests are pending or failed, and loads failed ones again.
 *
 * `usePiTimeSeries` keeps the previous response of a request when its URL
 * changes, so this remembers what each response and error was for. A previous
 * response stays while the same series load over another period, and is never
 * returned for other series.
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

  // What is being loaded. It follows the requests only after `usePiTimeSeries`
  // has cancelled the earlier ones: a response that arrives in between is still
  // for the previous request.
  let requested = signatures.value
  watch(signatures, (value) => (requested = value), { flush: 'post' })

  const loaded = shallowRef(new Map<string, LoadedResponse>())
  const failures = shallowRef(new Map<string, RequestSignature>())
  // A response and an error stay the same object while they are loaded again
  const recorded = new WeakSet<object>()

  function recordResponses(responses: [string, TimeSeriesResponse][]) {
    for (const [key, response] of responses) {
      const signature = requested.get(key)
      if (!signature || recorded.has(response)) continue
      recorded.add(response)
      loaded.value = new Map(loaded.value).set(key, { response, signature })
      const remaining = new Map(failures.value)
      if (remaining.delete(key)) failures.value = remaining
    }
  }

  function recordErrors(entries: Record<string, PiTimeSeriesEntry>) {
    for (const [key, { error }] of Object.entries(entries)) {
      const signature = requested.get(key)
      if (!signature || !error || recorded.has(error)) continue
      recorded.add(error)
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

  // Responses that `usePiTimeSeries` drops are dropped here too
  watch(
    () => Object.keys(main.responses.value),
    (current, previous) => {
      const dropped = previous.filter((key) => !current.includes(key))
      if (dropped.length === 0) return
      const next = new Map(loaded.value)
      for (const key of dropped) next.delete(key)
      loaded.value = next
    },
    { flush: 'sync' },
  )

  const keys = computed(() => requests.value.map(({ key }) => key))

  /** The latest response for the same series, maybe over another period */
  function getResponse(key: string) {
    const latest = loaded.value.get(key)
    return latest?.signature.data === signatures.value.get(key)?.data
      ? latest?.response
      : undefined
  }

  const isCurrent = (key: string) =>
    isSameUrl(loaded.value.get(key)?.signature, signatures.value.get(key))

  // A failed refresh of the same URL keeps its response
  const failedKeys = computed(() =>
    keys.value.filter(
      (key) =>
        !isCurrent(key) &&
        isSameUrl(failures.value.get(key), signatures.value.get(key)),
    ),
  )

  const pendingKeys = computed(() =>
    keys.value.filter(
      (key) => !isCurrent(key) && !failedKeys.value.includes(key),
    ),
  )

  /** Whether an earlier answer for the same series is known */
  function hasAnswered(key: string) {
    const data = signatures.value.get(key)?.data
    return (
      loaded.value.get(key)?.signature.data === data ||
      failures.value.get(key)?.data === data
    )
  }

  // While another period is loading, or failed to, the response stays
  const responses = computed(() => {
    const result: Record<string, TimeSeriesResponse> = {}
    for (const key of keys.value) {
      const response = getResponse(key)
      if (response) result[key] = response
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
    pendingKeys: pendingKeys.value,
    reloadingKeys: pendingKeys.value.filter(hasAnswered),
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
