import {
  PiWebserviceProvider,
  type ActionRequest,
  type TimeSeriesEvent,
  type TimeSeriesResult,
  type TimeSeriesResponse,
  type Header,
  type DomainAxisValue,
  type DomainAxisEventValuesStringArray,
} from '@deltares/fews-pi-requests'
import { computed, ref, shallowRef, toValue, watch } from 'vue'
import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue'
import {
  usePiTimeSeries,
  type UsePiTimeSeriesOptions,
} from '@deltares/fews-web-oc-composables'
import { absoluteUrl } from '../../lib/utils/absoluteUrl'
import { Series } from '../../lib/timeseries/timeSeries'
import { getSeriesIdentity } from '../../lib/timeseries/seriesIdentity'
import { SeriesUrlRequest } from '../../lib/timeseries/timeSeriesResource'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { convertFewsPiDateTimeToJsDate } from '@/lib/date'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import { clipSeries } from '@/lib/timeseries/shownPeriod'
import { useLoadStatus } from './loadStatus'
import { toRequestKey, type TimeSeriesQuery } from './query'

export type { TimeSeriesQuery }

export interface UseTimeSeriesReturn {
  series: ComputedRef<Record<string, Series>>
  loading: ComputedRef<boolean>
  refreshing: ComputedRef<boolean>
  loadingKeys: ComputedRef<string[]>
  requestRefresh: () => void
  pauseRefresh: () => void
  resumeRefresh: () => void
}

export interface UseTimeSeriesStatusReturn extends UseTimeSeriesReturn {
  /** Which requests are pending or failed, and to load failed ones again */
  loadStatus: ComputedRef<SeriesLoadStatus>
}

function timeZoneOffsetString(offset: number): string {
  const offsetInMinutes = offset * 60
  const minutes = offsetInMinutes % 60
  const hours = Math.round(offsetInMinutes / 60)
  return `+${hours.toString().padStart(2, '0')}:${minutes
    .toString()
    .padStart(2, '0')}`
}

interface TimeSeriesResource {
  id: string
  ensemble?: NonNullable<Series['ensemble']>
}

interface CachedTimeSeriesConversion {
  response: TimeSeriesResponse
  isGridTimeSeries: boolean
  hasDomains: boolean
  selectedTimeMs: number | undefined
  entries: [string, Series][]
}

function getTimeSeriesResource(
  key: string,
  index: number,
  isGridTimeSeries: boolean,
  header: Header | undefined,
): TimeSeriesResource {
  if (isGridTimeSeries) return { id: `${key}[${index}]` }
  const memberId = header?.ensembleMemberId ?? header?.ensembleMemberIndex
  if (memberId !== undefined) {
    return {
      id: `${key}[${encodeURIComponent(header?.ensembleId ?? '')}:${encodeURIComponent(memberId)}]`,
      ensemble: { requestKey: key, memberId },
    }
  }
  return { id: key }
}

function useTimeSeriesData(
  requests: MaybeRefOrGetter<ActionRequest[]>,
  options: MaybeRefOrGetter<TimeSeriesQuery>,
  fetchingEnabled?: MaybeRefOrGetter<boolean>,
  selectedTime?: MaybeRefOrGetter<Date | undefined>,
  refresh?: UsePiTimeSeriesOptions['refresh'],
  transformRequestUrl?: (request: string) => string,
  withLoadStatus = false,
) {
  const enabled = computed(
    () => fetchingEnabled === undefined || toValue(fetchingEnabled),
  )
  const requestEntries = computed(() => {
    const usedKeys = new Set<string>()

    return toValue(requests).map((request, index) => {
      const baseKey = request.key ?? `request-${index}`
      let key = baseKey
      let suffix = 1
      while (usedKeys.has(key)) {
        key = `${baseKey}#${suffix}`
        suffix += 1
      }
      usedKeys.add(key)

      return { key, request }
    })
  })
  const piRequests = computed(() =>
    requestEntries.value.map(({ key, request }) => ({
      key,
      relativeUrl: transformRequestUrl
        ? transformRequestUrl(request.request)
        : request.request,
    })),
  )
  const loader = withLoadStatus
    ? useLoadStatus(piRequests, options, enabled, refresh)
    : {
        ...usePiTimeSeries({
          requests: piRequests,
          query: options,
          enabled,
          refresh,
        }),
        status: undefined,
      }
  const {
    entries,
    responses,
    loading,
    refreshing,
    loadingKeys,
    requestRefresh,
    pauseRefresh,
    resumeRefresh,
  } = loader
  const conversionCache = new Map<string, CachedTimeSeriesConversion>()
  const series = computed(() => {
    const result: Record<string, Series> = {}
    const activeKeys = new Set<string>()
    const shownPeriod = toValue(options)?.shownPeriod
    let selectedTimeLoaded = false
    let currentSelectedTime: Date | undefined
    let currentSelectedTimeMs: number | undefined

    const getSelectedTime = () => {
      if (!selectedTimeLoaded) {
        currentSelectedTime = toValue(selectedTime)
        currentSelectedTimeMs = currentSelectedTime?.getTime()
        selectedTimeLoaded = true
      }
      return { currentSelectedTime, currentSelectedTimeMs }
    }

    requestEntries.value.forEach(({ key, request }) => {
      const response = responses.value[key]
      if (!response?.timeSeries) {
        conversionCache.delete(key)
        return
      }

      activeKeys.add(key)
      const isGridTimeSeries = request.request.includes('/timeseries/grid?')
      const cached = conversionCache.get(key)
      let convertedEntries: [string, Series][]

      if (
        cached !== undefined &&
        cached.response === response &&
        cached.isGridTimeSeries === isGridTimeSeries &&
        (!cached.hasDomains ||
          Object.is(
            cached.selectedTimeMs,
            getSelectedTime().currentSelectedTimeMs,
          ))
      ) {
        convertedEntries = cached.entries
      } else {
        const hasDomains = response.timeSeries.some(
          (ts) => ts.domains !== undefined,
        )
        const selected = hasDomains ? getSelectedTime() : undefined
        convertedEntries = []

        response.timeSeries.forEach((timeSeries, index) => {
          const resource = getTimeSeriesResource(
            key,
            index,
            isGridTimeSeries,
            timeSeries.header,
          )
          const converted = convertTimeSeriesResultToSeries(
            timeSeries,
            response,
            resource,
            selected?.currentSelectedTime,
          )
          if (converted === undefined) return
          convertedEntries.push([resource.id, converted])
        })

        conversionCache.set(key, {
          response,
          isGridTimeSeries,
          hasDomains,
          selectedTimeMs: selected?.currentSelectedTimeMs,
          entries: convertedEntries,
        })
      }

      for (const [id, item] of convertedEntries) {
        result[id] = shownPeriod ? clipSeries(item, shownPeriod) : item
      }
    })

    for (const key of conversionCache.keys()) {
      if (!activeKeys.has(key)) {
        conversionCache.delete(key)
      }
    }

    return result
  })

  return {
    timeSeries: {
      series,
      loading,
      refreshing,
      loadingKeys,
      requestRefresh,
      pauseRefresh,
      resumeRefresh,
    },
    entries,
    enabled,
    requestEntries,
    loadStatus: loader.status,
  }
}

export function useTimeSeries(
  requests: MaybeRefOrGetter<ActionRequest[]>,
  options: MaybeRefOrGetter<TimeSeriesQuery>,
  fetchingEnabled?: MaybeRefOrGetter<boolean>,
  selectedTime?: MaybeRefOrGetter<Date | undefined>,
  refresh?: UsePiTimeSeriesOptions['refresh'],
): UseTimeSeriesStatusReturn {
  const { timeSeries, loadStatus } = useTimeSeriesData(
    requests,
    options,
    fetchingEnabled,
    selectedTime,
    refresh,
    undefined,
    true,
  )
  return { ...timeSeries, loadStatus: loadStatus! }
}

export interface UsePaginatedTimeSeriesReturn extends UseTimeSeriesReturn {
  pageUpdate: Readonly<Ref<PaginatedTimeSeriesPageUpdate | undefined>>
  beforeStartTimeCount: Readonly<Ref<number>>
  afterEndTimeCount: Readonly<Ref<number>>
  isLoadingMore: Readonly<Ref<boolean>>
  /**
   * The sides at which there are or can be more events: false once loading
   * more at that side brought nothing new
   */
  canLoadMore: Readonly<Ref<{ before: boolean; after: boolean }>>
  loadMore: (direction: 'before' | 'after') => void
}

export interface PaginatedTimeSeriesPageUpdate {
  revision: number
  direction: 'before' | 'after'
}

export function usePaginatedTimeSeries(
  requests: MaybeRefOrGetter<ActionRequest[]>,
  options: MaybeRefOrGetter<TimeSeriesQuery>,
  fetchingEnabled?: MaybeRefOrGetter<boolean>,
  selectedTime?: MaybeRefOrGetter<Date | undefined>,
  refresh?: UsePiTimeSeriesOptions['refresh'],
  pageSize = 20,
): UsePaginatedTimeSeriesReturn {
  const beforeStartTimeCount = ref(0)
  const afterEndTimeCount = ref(0)
  const isLoadingMore = ref(false)
  const pageUpdate = ref<PaginatedTimeSeriesPageUpdate>()
  const canLoadMore = ref({ before: true, after: true })
  let pendingPage:
    | {
        direction: 'before' | 'after'
        updatedAt: Map<string, Date | undefined>
        boundaries: Map<string, number>
      }
    | undefined
  /**
   * The start when earlier rows were loaded. While the period moves it stays,
   * as those rows are counted from it and would go.
   */
  const keptStart = shallowRef<Date>()
  const query = computed<TimeSeriesQuery>(() => {
    const current = toValue(options)
    const { shownPeriod } = current
    if (!shownPeriod) return current
    // The extra rows are outside of the period
    return {
      ...current,
      startTime: keptStart.value ?? current.startTime,
      shownPeriod: {
        startTime:
          beforeStartTimeCount.value > 0 ? undefined : shownPeriod.startTime,
        endTime: afterEndTimeCount.value > 0 ? undefined : shownPeriod.endTime,
      },
    }
  })
  const { timeSeries, entries, enabled, requestEntries } = useTimeSeriesData(
    requests,
    query,
    fetchingEnabled,
    selectedTime,
    refresh,
    (request) =>
      withPaginationCounts(
        request,
        beforeStartTimeCount.value,
        afterEndTimeCount.value,
      ),
  )
  const { loading, refreshing } = timeSeries

  function getBoundaries(direction: 'before' | 'after') {
    const boundaries = new Map<string, number>()
    for (const [key, series] of Object.entries(timeSeries.series.value)) {
      for (const event of series.data ?? []) {
        const timestamp = event.x instanceof Date ? event.x.getTime() : event.x
        if (timestamp === null || !Number.isFinite(timestamp)) continue
        const boundary = boundaries.get(key)
        if (
          boundary === undefined ||
          (direction === 'before' ? timestamp < boundary : timestamp > boundary)
        ) {
          boundaries.set(key, timestamp)
        }
      }
    }
    return boundaries
  }

  function forgetPages() {
    canLoadMore.value = { before: true, after: true }
    pendingPage = undefined
    isLoadingMore.value = false
    keptStart.value = undefined
    beforeStartTimeCount.value = 0
    afterEndTimeCount.value = 0
  }
  watch(() => toValue(requests), forgetPages, { deep: true, flush: 'sync' })
  watch(
    [
      () => toValue(options).periodKey ?? '',
      () => toRequestKey(toValue(options)),
    ],
    ([periodKey], [previousKey]) => {
      if (periodKey === '' || periodKey !== previousKey) forgetPages()
      // The same period has moved: there can be more after it by now
      else canLoadMore.value = { ...canLoadMore.value, after: true }
    },
    { flush: 'sync' },
  )

  watch([loading, refreshing], ([isLoading, isRefreshing]) => {
    if (isLoading || isRefreshing) return

    isLoadingMore.value = false
    if (pendingPage === undefined) return

    const hasSuccessfulResponse = Object.entries(entries.value).some(
      ([key, entry]) => entry.updatedAt !== pendingPage?.updatedAt.get(key),
    )
    const allRequestsSucceeded = requestEntries.value.every(({ key }) => {
      const updatedAt = entries.value[key]?.updatedAt
      return (
        updatedAt !== undefined && updatedAt !== pendingPage?.updatedAt.get(key)
      )
    })
    if (allRequestsSucceeded) {
      const { direction, boundaries } = pendingPage
      const hasAdditionalEvents = [...getBoundaries(direction)].some(
        ([key, boundary]) => {
          const previous = boundaries.get(key)
          return (
            previous === undefined ||
            (direction === 'before' ? boundary < previous : boundary > previous)
          )
        },
      )
      canLoadMore.value = {
        ...canLoadMore.value,
        [direction]: hasAdditionalEvents,
      }
    }
    if (hasSuccessfulResponse) {
      pageUpdate.value = {
        revision: (pageUpdate.value?.revision ?? 0) + 1,
        direction: pendingPage.direction,
      }
    }
    pendingPage = undefined
  })

  function loadMore(direction: 'before' | 'after') {
    if (
      !enabled.value ||
      requestEntries.value.length === 0 ||
      loading.value ||
      refreshing.value ||
      isLoadingMore.value ||
      !canLoadMore.value[direction]
    ) {
      return
    }

    pendingPage = {
      direction,
      boundaries: getBoundaries(direction),
      updatedAt: new Map(
        Object.entries(entries.value).map(([key, entry]) => [
          key,
          entry.updatedAt,
        ]),
      ),
    }
    isLoadingMore.value = true
    if (direction === 'before') {
      keptStart.value ??= toValue(options).startTime ?? undefined
      beforeStartTimeCount.value += pageSize
    } else {
      afterEndTimeCount.value += pageSize
    }
  }

  return {
    ...timeSeries,
    pageUpdate,
    beforeStartTimeCount,
    afterEndTimeCount,
    isLoadingMore,
    canLoadMore,
    loadMore,
  }
}

function withPaginationCounts(
  request: string,
  beforeStartTimeCount: number,
  afterEndTimeCount: number,
): string {
  const hashIndex = request.indexOf('#')
  const hash = hashIndex === -1 ? '' : request.slice(hashIndex)
  const requestWithoutHash =
    hashIndex === -1 ? request : request.slice(0, hashIndex)
  const queryIndex = requestWithoutHash.indexOf('?')
  const path =
    queryIndex === -1
      ? requestWithoutHash
      : requestWithoutHash.slice(0, queryIndex)
  const query = new URLSearchParams(
    queryIndex === -1 ? '' : requestWithoutHash.slice(queryIndex + 1),
  )

  if (beforeStartTimeCount > 0) {
    query.set('beforeStartTimeCount', String(beforeStartTimeCount))
  } else {
    query.delete('beforeStartTimeCount')
  }
  if (afterEndTimeCount > 0) {
    query.set('afterEndTimeCount', String(afterEndTimeCount))
  } else {
    query.delete('afterEndTimeCount')
  }

  const search = query.toString()
  return path + (search ? `?${search}` : '') + hash
}

export async function fetchTimeSeriesHeaders(
  baseUrl: string,
  requests: ActionRequest[],
) {
  const piProvider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  const promises = requests.map(async (request) => {
    const url = absoluteUrl(`${baseUrl}/${request.request}`)
    url.searchParams.set('onlyHeaders', 'true')
    const relativeUrl = request.request.split('?')[0] + url.search
    const timeSeriesResponse =
      await piProvider.getTimeSeriesWithRelativeUrl(relativeUrl)
    return (
      timeSeriesResponse.timeSeries
        ?.flatMap((ts) => ts.header)
        .filter((header) => header !== undefined) ?? []
    )
  })

  const settled = await Promise.allSettled(promises)
  const results = settled.filter((result) => result.status === 'fulfilled')

  const headers: Record<string, Header[]> = {}
  requests.forEach((request, index) => {
    const key = request.key ?? ''
    headers[key] = results[index].value
  })
  return headers
}

export function useTimeSeriesHeaders(
  filterId: MaybeRefOrGetter<string | undefined>,
) {
  const requests = computed(() => {
    const id = toValue(filterId)
    return id === undefined
      ? []
      : [{ key: `headers-${id}`, filter: { filterId: id } }]
  })
  const { responses } = usePiTimeSeries({
    requests,
    query: { onlyHeaders: true },
    enabled: computed(() => toValue(filterId) !== undefined),
  })
  const timeSeriesHeaders = computed(() =>
    Object.values(responses.value).flatMap(
      (response) =>
        response.timeSeries
          ?.flatMap((timeSeries) => timeSeries.header)
          .filter((header): header is Header => header !== undefined) ?? [],
    ),
  )

  return {
    timeSeriesHeaders,
  }
}

export interface TimeSeriesEditHeader {
  version?: string
  timeZone?: string
}

export async function postTimeSeriesEdit(
  baseUrl: string,
  requests: ActionRequest[],
  data: Record<string, TimeSeriesEvent[]>,
  version: string,
  timeZone: string,
  seriesHeaders?: Record<string, TimeSeriesEditHeader>,
) {
  const piProvider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  const edits = Object.entries(data).flatMap(([timeSeriesId, events]) => {
    const request = requests.find((r) => r.key === timeSeriesId)
    if (!request?.editRequest) return []
    const url = absoluteUrl(`${baseUrl}${request.editRequest}`)
    const header = seriesHeaders?.[timeSeriesId]
    return [
      {
        url: url.toString(),
        payload: {
          version: header?.version ?? version,
          timeZone: header?.timeZone ?? timeZone,
          timeSeries: [{ events }],
        },
      },
    ]
  })

  await Promise.all(
    edits.map(({ url, payload }) =>
      piProvider.postTimeSeriesEdit(url, payload),
    ),
  )
}

function convertTimeSeriesResultToSeries(
  timeSeries: TimeSeriesResult,
  response: TimeSeriesResponse,
  resource: TimeSeriesResource,
  selectedTime?: Date,
): Series | undefined {
  const header = timeSeries.header
  if (header === undefined) return undefined

  const seriesRequest = new SeriesUrlRequest(
    'fews-pi',
    `dummyUrl-for-resource-${resource.id}`,
  )
  const series = new Series(seriesRequest)

  series.ensemble = resource.ensemble
  series.missingValue = header.missVal
  const timeZone =
    response.timeZone === undefined
      ? 'Z'
      : timeZoneOffsetString(+response.timeZone)
  series.header.timeZone = timeZone
  series.header.version = response.version
  series.header.name = `${header.stationName} - ${header.parameterId} (${header.moduleInstanceId})`

  series.header.unit = header.units
  series.header.timeStep = header.timeStep
  series.header.valueType = header.type
  series.header.parameter = header.parameterId
  series.header.location = header.stationName
  series.header.locationId = header.locationId
  series.header.source = header.moduleInstanceId
  series.header.thresholds = header.thresholds
  series.header.identity = getSeriesIdentity(header)
  if (header.forecastDate) {
    series.header.forecastDate = convertFewsPiDateTimeToJsDate(
      header.forecastDate,
      timeZone,
    )
  }
  series.start = convertFewsPiDateTimeToJsDate(header.startDate, timeZone)
  series.end = convertFewsPiDateTimeToJsDate(header.endDate, timeZone)
  if (timeSeries.events) {
    series.data = timeSeries.events.map((event) => {
      return {
        x: convertFewsPiDateTimeToJsDate(event, timeZone),
        y: event.value === series.missingValue ? null : +event.value,
        flag: event.flag,
        flagSource: event.flagSource,
        comment: event.comment,
        user: event.user,
      }
    })
  } else if (timeSeries.domains && selectedTime) {
    series.domains = timeSeries.domains
    fillSeriesForElevation(series, selectedTime)
  }
  series.lastUpdated = new Date()

  return series
}

/**
 * Finds the event in the time series that matches the current date and returns it along the most recent domainAxisValues, which are needed to fill the elevation data.
 */
function findCurrentEventWithCorrespondingDomainAxisValues(
  timeSeries: Series,
  currentDate: Date,
) {
  if (timeSeries.domains === undefined) {
    throw new Error('No domains found')
  }

  const timeZone = timeSeries.header.timeZone

  let domainAxisValues: DomainAxisValue | undefined = undefined

  for (const domain of timeSeries.domains) {
    if (domain.domainAxisValues) {
      // Keep track of the most recent domain axis values encountered while iterating.
      // These latest values are then paired with the matching event found later in this loop.
      domainAxisValues = domain.domainAxisValues[0]
    }

    if (domain.events === undefined) continue

    for (const event of domain.events) {
      const date = event.date
      const time = event.time
      if (date === undefined || time === undefined) continue

      const eventDate = convertFewsPiDateTimeToJsDate({ date, time }, timeZone)
      if (eventDate.getTime() === currentDate.getTime()) {
        return {
          domainAxisValues,
          event,
        }
      }
    }
  }
}

function fillSeriesForElevation(timeSeries: Series, currentDate: Date): void {
  const result = findCurrentEventWithCorrespondingDomainAxisValues(
    timeSeries,
    currentDate,
  )

  // convert domain.values to an array of numbers
  const domainValues =
    result?.domainAxisValues?.values?.map((value) => +value[0]) ?? []
  const event = result?.event

  const missingValue = timeSeries.missingValue

  if (event === undefined) {
    timeSeries.data = []
    return
  }
  timeSeries.profileTime = currentDate

  const isMissing = (value: DomainAxisEventValuesStringArray | undefined) => {
    return missingValue !== undefined && value?.includes(missingValue)
  }

  timeSeries.data = domainValues.flatMap((domainValue, index) => {
    const eventValue = event.values?.[index]
    const eventFlag = event.flag as TimeSeriesEvent['flag']

    if (isMissing(eventValue)) return []

    const x = eventValue === undefined ? null : +eventValue

    return [
      {
        x,
        y: domainValue,
        flag: eventFlag,
      },
    ]
  })
}
