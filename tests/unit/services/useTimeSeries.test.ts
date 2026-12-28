import { computed, effectScope, ref, shallowRef } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import type {
  ActionRequest,
  TimeSeriesResponse,
} from '@deltares/fews-pi-requests'

const mocks = vi.hoisted(() => ({
  usePiTimeSeries: vi.fn(),
}))

vi.mock('@deltares/fews-web-oc-composables', () => ({
  usePiTimeSeries: mocks.usePiTimeSeries,
}))

import { useTimeSeries } from '@/services/useTimeSeries'
import { answerKeys } from './keyedEntries'

function createOrdinaryResponse(value: string): TimeSeriesResponse {
  return {
    timeSeries: [
      {
        header: {
          stationName: 'Station',
          parameterId: 'level',
          moduleInstanceId: 'module',
          missVal: '-999',
          startDate: { date: '2025-01-01', time: '00:00:00' },
          endDate: { date: '2025-01-01', time: '01:00:00' },
        },
        events: [{ date: '2025-01-01', time: '00:00:00', value, flag: '0' }],
      },
    ],
  }
}

function createElevationResponse(): TimeSeriesResponse {
  return {
    timeSeries: [
      {
        header: {
          stationName: 'Station',
          parameterId: 'temperature',
          moduleInstanceId: 'module',
          missVal: '-999',
          startDate: { date: '2025-01-01', time: '00:00:00' },
          endDate: { date: '2025-01-01', time: '01:00:00' },
        },
        domains: [
          {
            domainAxisValues: [
              {
                parameterId: 'elevation',
                values: [['10'], ['20']],
              },
            ],
            events: [
              {
                date: '2025-01-01',
                time: '00:00:00',
                flag: '0',
                values: [['1.5'], ['2.5']],
              },
              {
                date: '2025-01-01',
                time: '01:00:00',
                flag: '0',
                values: [['3.5'], ['4.5']],
              },
            ],
          },
        ],
      },
    ],
  }
}

function mockPiTimeSeries(
  responses: ReturnType<typeof shallowRef<Record<string, TimeSeriesResponse>>>,
) {
  const mocked = {
    responses,
    loading: computed(() => false),
    refreshing: computed(() => false),
    loadingKeys: computed(() => []),
    requestRefresh: vi.fn(),
    pauseRefresh: vi.fn(),
    resumeRefresh: vi.fn(),
  }
  mocks.usePiTimeSeries.mockImplementation((options) =>
    answerKeys(options, mocked),
  )
}

describe('useTimeSeries header', () => {
  it('has the thresholds with their groups', () => {
    const thresholds = [{ value: '1.5', name: 'High', groupId: 'made-up' }]
    const response = createOrdinaryResponse('10')
    response.timeSeries![0].header!.thresholds = thresholds
    mockPiTimeSeries(
      shallowRef({ first: response, second: createOrdinaryResponse('20') }),
    )
    const scope = effectScope()
    const { series } = scope.run(() =>
      useTimeSeries(
        [
          { key: 'first', request: '/timeseries?id=1' },
          { key: 'second', request: '/timeseries?id=2' },
        ],
        {},
      ),
    )!
    expect(series.value.first.header.thresholds).toEqual(thresholds)
    expect(series.value.second.header.thresholds).toBeUndefined()
    scope.stop()
  })
})

describe('useTimeSeries conversion cache', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('preserves Series instance and lastUpdated for unchanged keys when another response arrives or updates', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-01-01T00:00:00Z'))

    const firstResponse = createOrdinaryResponse('10')
    const secondResponse = createOrdinaryResponse('20')
    const responses = shallowRef<Record<string, TimeSeriesResponse>>({
      first: firstResponse,
    })
    mockPiTimeSeries(responses)

    const scope = effectScope()
    const result = scope.run(() =>
      useTimeSeries(
        [
          { key: 'first', request: '/timeseries?id=1' },
          { key: 'second', request: '/timeseries?id=2' },
        ],
        {},
      ),
    )!

    const initialFirstSeries = result.series.value.first
    const initialFirstLastUpdated = initialFirstSeries.lastUpdated
    expect(initialFirstSeries.data?.[0].y).toBe(10)
    expect(result.series.value.second).toBeUndefined()

    vi.advanceTimersByTime(5_000)
    responses.value = {
      first: firstResponse,
      second: secondResponse,
    }

    expect(result.series.value.first).toBe(initialFirstSeries)
    expect(result.series.value.first.lastUpdated).toBe(initialFirstLastUpdated)
    const initialSecondSeries = result.series.value.second
    expect(initialSecondSeries.data?.[0].y).toBe(20)

    vi.advanceTimersByTime(5_000)
    responses.value = {
      first: firstResponse,
      second: createOrdinaryResponse('30'),
    }

    expect(result.series.value.first).toBe(initialFirstSeries)
    expect(result.series.value.first.lastUpdated).toBe(initialFirstLastUpdated)
    expect(result.series.value.second).not.toBe(initialSecondSeries)
    expect(result.series.value.second.data?.[0].y).toBe(30)

    scope.stop()
  })

  it('reuses non-domain series when selectedTime changes while reconverting domain series', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-01-01T00:00:00Z'))

    const ordinaryResponse = createOrdinaryResponse('15')
    const elevationResponse = createElevationResponse()
    const responses = shallowRef<Record<string, TimeSeriesResponse>>({
      ordinary: ordinaryResponse,
      elevation: elevationResponse,
    })
    mockPiTimeSeries(responses)

    const selectedTime = ref<Date | undefined>(new Date('2025-01-01T00:00:00Z'))
    const scope = effectScope()
    const result = scope.run(() =>
      useTimeSeries(
        [
          { key: 'ordinary', request: '/timeseries?id=ordinary' },
          { key: 'elevation', request: '/timeseries?id=elevation' },
        ],
        {},
        true,
        selectedTime,
      ),
    )!

    const initialOrdinary = result.series.value.ordinary
    const initialElevation = result.series.value.elevation
    expect(initialElevation.data).toEqual([
      { x: 1.5, y: 10, flag: '0' },
      { x: 2.5, y: 20, flag: '0' },
    ])

    // Same timestamp as a new Date instance should hit cache for both.
    vi.advanceTimersByTime(5_000)
    selectedTime.value = new Date('2025-01-01T00:00:00Z')
    expect(result.series.value.ordinary).toBe(initialOrdinary)
    expect(result.series.value.elevation).toBe(initialElevation)

    // New timestamp should reconvert only the domain series.
    vi.advanceTimersByTime(5_000)
    selectedTime.value = new Date('2025-01-01T01:00:00Z')
    expect(result.series.value.ordinary).toBe(initialOrdinary)
    expect(result.series.value.ordinary.lastUpdated).toBe(
      initialOrdinary.lastUpdated,
    )
    expect(result.series.value.elevation).not.toBe(initialElevation)
    expect(result.series.value.elevation.data).toEqual([
      { x: 3.5, y: 10, flag: '0' },
      { x: 4.5, y: 20, flag: '0' },
    ])

    // Clearing selectedTime should reconvert only the domain series.
    vi.advanceTimersByTime(5_000)
    selectedTime.value = undefined
    expect(result.series.value.ordinary).toBe(initialOrdinary)
    expect(result.series.value.elevation.data).toBeUndefined()

    scope.stop()
  })

  it('evicts cached entries when requests are removed, responses become undefined, or grid flag changes', () => {
    const firstResponse = createOrdinaryResponse('1')
    const secondResponse = createOrdinaryResponse('2')
    const responses = shallowRef<Record<string, TimeSeriesResponse>>({
      first: firstResponse,
      second: secondResponse,
    })
    mockPiTimeSeries(responses)

    const requests = ref<ActionRequest[]>([
      { key: 'first', request: '/timeseries?id=1' },
      { key: 'second', request: '/timeseries?id=2' },
    ])

    const scope = effectScope()
    const result = scope.run(() => useTimeSeries(requests, {}))!

    const initialFirst = result.series.value.first
    const initialSecond = result.series.value.second

    // Removing a request evicts its cache entry.
    requests.value = [{ key: 'second', request: '/timeseries?id=2' }]
    expect(result.series.value.first).toBeUndefined()
    expect(result.series.value.second).toBe(initialSecond)

    // Re-adding the request with the same response object must reconvert because it was evicted.
    requests.value = [
      { key: 'first', request: '/timeseries?id=1' },
      { key: 'second', request: '/timeseries?id=2' },
    ]
    const reconvertedFirst = result.series.value.first
    expect(reconvertedFirst).not.toBe(initialFirst)
    expect(result.series.value.second).toBe(initialSecond)

    // Dropping a response from responses.value evicts its cache entry.
    responses.value = { first: firstResponse }
    expect(result.series.value.first).toBe(reconvertedFirst)
    expect(result.series.value.second).toBeUndefined()

    responses.value = { first: firstResponse, second: secondResponse }
    expect(result.series.value.first).toBe(reconvertedFirst)
    expect(result.series.value.second).not.toBe(initialSecond)

    // Changing between non-grid and grid request invalidates the cache entry.
    requests.value = [
      { key: 'first', request: '/timeseries/grid?id=1' },
      { key: 'second', request: '/timeseries?id=2' },
    ]
    expect(result.series.value.first).toBeUndefined()
    expect(result.series.value['first[0]']).toBeDefined()
    expect(result.series.value['first[0]']).not.toBe(reconvertedFirst)

    scope.stop()
  })
})
