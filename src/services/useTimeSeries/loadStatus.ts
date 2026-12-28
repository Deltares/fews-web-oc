import {
  computed,
  effectScope,
  onScopeDispose,
  shallowReactive,
  toValue,
  watch,
  type ComputedRef,
  type EffectScope,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'
import {
  usePiTimeSeries,
  type PiTimeSeriesEntry,
  type UsePiTimeSeriesOptions,
  type UsePiTimeSeriesReturn,
} from '@deltares/fews-web-oc-composables'
import type { TimeSeriesResponse } from '@deltares/fews-pi-requests'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import { clipPeriod } from '@/lib/timeseries/shownPeriod'
import { toRequestKey, type TimeSeriesQuery } from './query'

interface Request {
  key: string
  relativeUrl: string
}

/**
 * The key of a request for `usePiTimeSeries`: its own key and which series it
 * asks, so without the period and resolution.
 */
function getDataKey(
  { key, relativeUrl }: Request,
  query: TimeSeriesQuery,
): string {
  const [path, search] = relativeUrl.split('?')
  const parameters = new URLSearchParams(search)
  for (const name of ['startTime', 'endTime', 'thinning']) {
    parameters.delete(name)
  }
  parameters.sort()
  return JSON.stringify([
    key,
    path,
    parameters.toString(),
    !!query.convertDatum,
    !!query.useDisplayUnits,
    !!query.onlyHeaders,
  ])
}

const isLoading = (entry: PiTimeSeriesEntry | undefined) =>
  !!entry && (entry.loading || entry.refreshing)

/** Whether a retry has a response that the main instance does not have yet */
function isNewer(
  retried: PiTimeSeriesEntry | undefined,
  main: PiTimeSeriesEntry | undefined,
): boolean {
  if (!retried?.response) return false
  return !main?.updatedAt || retried.updatedAt! > main.updatedAt
}

/** The period that the requests ask, if the query gives one */
function getPeriod(
  query: TimeSeriesQuery | undefined,
): [Date, Date] | undefined {
  const { startTime, endTime } = query ?? {}
  return startTime?.getTime() && endTime?.getTime()
    ? [startTime, endTime]
    : undefined
}

/**
 * `usePiTimeSeries` that tells which requests are pending or failed, and loads
 * failed ones again.
 *
 * It keeps a response only under the same key, so the requests get a key that
 * changes with the series they ask: a response stays while the same series load
 * over another period, and is never read for other series.
 *
 * It can only load all its requests, so a failed one is loaded again by an
 * instance of its own.
 */
export function useLoadStatus(
  requests: ComputedRef<Request[]>,
  query: MaybeRefOrGetter<TimeSeriesQuery>,
  enabled: Ref<boolean>,
  refresh?: UsePiTimeSeriesOptions['refresh'],
) {
  const dataRequests = computed(() => {
    const options = toValue(query) ?? {}
    return requests.value.map(({ key, relativeUrl }) => ({
      key: getDataKey({ key, relativeUrl }, options),
      requestKey: key,
      relativeUrl,
    }))
  })
  const piRequests = computed(() =>
    dataRequests.value.map(({ key, relativeUrl }) => ({ key, relativeUrl })),
  )
  const main = usePiTimeSeries({
    requests: piRequests,
    query,
    enabled,
    refresh,
  })

  interface Retry {
    scope: EffectScope
    instance: UsePiTimeSeriesReturn
    /** The success of this retry that a failure of the main instance followed */
    outdatedSuccess?: Date
  }
  const retries = shallowReactive(new Map<string, Retry>())

  function startRetry(dataKey: string) {
    const scope = effectScope(true)
    const instance = scope.run(() =>
      usePiTimeSeries({
        requests: computed(() =>
          piRequests.value.filter(({ key }) => key === dataKey),
        ),
        query,
        enabled,
        refresh: { policies: [] },
      }),
    )!
    retries.set(dataKey, { scope, instance })
  }

  function stopRetries(isKept: (dataKey: string) => boolean) {
    for (const [dataKey, { scope }] of retries) {
      if (isKept(dataKey)) continue
      scope.stop()
      retries.delete(dataKey)
    }
  }

  onScopeDispose(() => stopRetries(() => false))

  const getRetry = (dataKey: string) =>
    retries.get(dataKey)?.instance.entries.value[dataKey]

  // A failure after a successful retry counts again. Errors have no time, so
  // this is noted when they happen.
  watch(
    main.entries,
    (entries, before) => {
      for (const [dataKey, retry] of retries) {
        const error = entries[dataKey]?.error
        const success = getRetry(dataKey)
        const isNewError = !!error && error !== before[dataKey]?.error
        if (isNewError && success && !isLoading(success) && !success.error) {
          retries.set(dataKey, {
            ...retry,
            outdatedSuccess: success.updatedAt,
          })
        }
      }
    },
    { flush: 'sync' },
  )

  // Another period makes retries obsolete, unless their lines are the only ones
  watch(
    () => JSON.stringify([piRequests.value, toRequestKey(toValue(query))]),
    () =>
      stopRetries(
        (dataKey) =>
          piRequests.value.some(({ key }) => key === dataKey) &&
          isNewer(getRetry(dataKey), main.entries.value[dataKey]),
      ),
    { flush: 'sync' },
  )

  /** What a request has now */
  function getState(key: string) {
    const entry = main.entries.value[key]
    const retry = getRetry(key)
    const useRetry = isNewer(retry, entry)
    const isRecovered =
      useRetry &&
      !isLoading(retry) &&
      !retry?.error &&
      retry?.updatedAt !== retries.get(key)?.outdatedSuccess
    const isPending =
      !isRecovered &&
      // While disabled nothing is asked, also not for a changed request
      (!enabled.value ||
        !entry ||
        isLoading(entry) ||
        (!entry.response && !entry.error))
    return {
      response: (useRetry ? retry : entry)?.response,
      isPending,
      isFailed: !isRecovered && !isPending && !!entry?.error,
      isRetrying: isLoading(retry),
      isLoading: isLoading(entry),
    }
  }

  const states = computed(() =>
    dataRequests.value.map(({ key, requestKey }) => ({
      key: requestKey,
      dataKey: key,
      ...getState(key),
    })),
  )
  const keysWhere = (test: (state: (typeof states.value)[number]) => boolean) =>
    states.value.filter(test).map(({ key }) => key)

  const responses = computed(() => {
    const result: Record<string, TimeSeriesResponse> = {}
    for (const { key, response } of states.value) {
      if (response) result[key] = response
    }
    return result
  })

  function retry(failed: string[]) {
    for (const { key, requestKey } of dataRequests.value) {
      if (!failed.includes(requestKey)) continue
      const running = retries.get(key)
      if (!running) startRetry(key)
      else if (!isLoading(getRetry(key))) void running.instance.fetch()
    }
  }

  const status = computed<SeriesLoadStatus>(() => {
    const requestedPeriod = getPeriod(toValue(query))
    return {
      keys: states.value.map(({ key }) => key),
      dataKeys: Object.fromEntries(
        states.value.map(({ key, dataKey }) => [key, dataKey]),
      ),
      pendingKeys: keysWhere((state) => state.isPending),
      failedKeys: keysWhere((state) => state.isFailed),
      retryingKeys: keysWhere((state) => state.isFailed && state.isRetrying),
      period:
        requestedPeriod &&
        clipPeriod(requestedPeriod, toValue(query)?.shownPeriod),
      requestedPeriod,
      retry,
    }
  })

  return {
    ...main,
    responses,
    // Also while other series load under a key that had a response
    loading: computed(
      () =>
        enabled.value &&
        states.value.some((state) => !state.response && !state.isFailed),
    ),
    loadingKeys: computed(() => keysWhere((state) => state.isLoading)),
    status,
  }
}
