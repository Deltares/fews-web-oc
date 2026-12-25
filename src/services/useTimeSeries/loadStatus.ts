import {
  computed,
  ref,
  shallowReactive,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'
import {
  usePiTimeSeries,
  type PiTimeSeriesEntry,
  type PiTimeSeriesQueryOptions,
  type UsePiTimeSeriesReturn,
} from '@deltares/fews-web-oc-composables'
import type { TimeSeriesResponse } from '@deltares/fews-pi-requests'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'

interface Request {
  key: string
  relativeUrl: string
}

interface RequestUrl {
  /** The URL as `usePiTimeSeries` asks it */
  url: string
  /** The URL without period and resolution: which series it asks */
  data: string
}

/** What is known about one request key */
interface KeyRecord {
  /** Responses and errors already taken: they stay while loading again */
  seen: WeakSet<object>
  response?: TimeSeriesResponse
  responseUrl?: RequestUrl
  failedUrl?: RequestUrl
}

const PERIOD_PARAMETERS = ['startTime', 'endTime', 'thinning']

/** Resolves a request like `usePiTimeSeries` does, to tell URLs apart */
function resolveUrl(
  relativeUrl: string,
  query: PiTimeSeriesQueryOptions,
): RequestUrl {
  const url = new URL(relativeUrl, 'https://fews.invalid/')
  const parameters = url.searchParams
  const { startTime, endTime } = query
  // The URL has whole seconds
  const toPiDateTime = (date: Date) =>
    date.toISOString().replace(/\.\d{3}Z$/, 'Z')
  if (startTime) parameters.set('startTime', toPiDateTime(startTime))
  if (endTime) parameters.set('endTime', toPiDateTime(endTime))
  // The value depends on the width of the window, which changes no request
  if (query.thinning && startTime && endTime) parameters.set('thinning', '')
  if (query.convertDatum) parameters.set('convertDatum', 'true')
  if (query.useDisplayUnits) parameters.set('useDisplayUnits', 'true')
  if (query.onlyHeaders) parameters.set('onlyHeaders', 'true')
  parameters.sort()

  const resolved = url.toString()
  for (const name of PERIOD_PARAMETERS) parameters.delete(name)
  return { url: resolved, data: url.toString() }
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
  requests: ComputedRef<Request[]>,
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

  const urls = computed(() => {
    const options = toValue(query) ?? {}
    return new Map(
      requests.value.map(({ key, relativeUrl }) => [
        key,
        resolveUrl(relativeUrl, options),
      ]),
    )
  })

  // What is being loaded. It follows the requests only after `usePiTimeSeries`
  // has cancelled the earlier ones: a response that arrives in between is still
  // for the previous request.
  let requested = urls.value
  watch(urls, (value) => (requested = value), { flush: 'post' })

  const records = shallowReactive(new Map<string, KeyRecord>())

  // A record goes with its key
  watch(
    urls,
    (value) => {
      for (const key of records.keys()) {
        if (!value.has(key)) records.delete(key)
      }
    },
    { flush: 'sync' },
  )

  /** The record to update, unless this response or error was taken before */
  function take(key: string, value: object) {
    const url = requested.get(key)
    if (!url || !urls.value.has(key)) return
    const record = records.get(key) ?? { seen: new WeakSet() }
    if (record.seen.has(value)) return
    record.seen.add(value)
    return { record, url }
  }

  function recordResponses(responses: [string, TimeSeriesResponse][]) {
    for (const [key, response] of responses) {
      const taken = take(key, response)
      if (!taken) continue
      const { record, url } = taken
      records.set(key, { seen: record.seen, response, responseUrl: url })
    }
  }

  function recordErrors(entries: Record<string, PiTimeSeriesEntry>) {
    for (const [key, { error }] of Object.entries(entries)) {
      const taken = error && take(key, error)
      if (taken) records.set(key, { ...taken.record, failedUrl: taken.url })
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
      for (const key of previous) {
        if (!current.includes(key)) records.delete(key)
      }
    },
    { flush: 'sync' },
  )

  watch(
    () => JSON.stringify([...urls.value]),
    () => (retriedKeys.value = []),
  )

  /** What a key has for its current request */
  function getState(key: string, url: RequestUrl) {
    const record = records.get(key)
    // A response of the same series stays while another period is loading
    const response =
      record?.responseUrl?.data === url.data ? record.response : undefined
    const isCurrent = !!response && record?.responseUrl?.url === url.url
    return {
      key,
      response,
      // A failed refresh of the same URL keeps its response
      isFailed: !isCurrent && record?.failedUrl?.url === url.url,
      isCurrent,
      // Whether an earlier answer for these series is known
      isAnswered: !!response || record?.failedUrl?.data === url.data,
    }
  }

  const states = computed(() =>
    [...urls.value].map(([key, url]) => getState(key, url)),
  )

  const responses = computed(() => {
    const result: Record<string, TimeSeriesResponse> = {}
    for (const { key, response } of states.value) {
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

  const status = computed<SeriesLoadStatus>(() => {
    const pending = states.value.filter((s) => !s.isCurrent && !s.isFailed)
    const failedKeys = states.value.filter((s) => s.isFailed).map((s) => s.key)
    return {
      keys: states.value.map((s) => s.key),
      pendingKeys: pending.map((s) => s.key),
      reloadingKeys: pending.filter((s) => s.isAnswered).map((s) => s.key),
      failedKeys,
      retryingKeys: failedKeys.filter(
        (key) =>
          isLoading(main.entries.value[key]) ||
          isLoading(retried.entries.value[key]),
      ),
      refreshing: main.refreshing.value,
      retry,
    }
  })

  return { status, responses }
}
