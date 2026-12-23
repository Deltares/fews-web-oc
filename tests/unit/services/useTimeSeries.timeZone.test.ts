import { computed, effectScope, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  ActionRequest,
  TimeSeriesResponse,
} from '@deltares/fews-pi-requests'

const mocks = vi.hoisted(() => ({
  usePiTimeSeries: vi.fn(),
  postTimeSeriesEdit: vi.fn(),
  flags: [],
}))

vi.mock('@deltares/fews-web-oc-composables', () => ({
  usePiTimeSeries: mocks.usePiTimeSeries,
}))

vi.mock('@deltares/fews-pi-requests', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@deltares/fews-pi-requests')>()
  return {
    ...actual,
    PiWebserviceProvider: class {
      postTimeSeriesEdit = mocks.postTimeSeriesEdit
    },
  }
})

vi.mock('@/stores/fewsProperties', () => ({
  useFewsPropertiesStore: () => ({ flags: mocks.flags }),
}))

import {
  postTimeSeriesEdit,
  timeZoneOffsetString,
  useTimeSeries,
} from '@/services/useTimeSeries'
import { tableDataToTimeSeries } from '@/lib/table/tableData'
import { convertFewsPiDateTimeToJsDate } from '@/lib/date'

describe('timeZoneOffsetString', () => {
  it.each([
    { offset: 0, expected: '+00:00' },
    { offset: -0, expected: '+00:00' },
    { offset: 1, expected: '+01:00' },
    { offset: 2, expected: '+02:00' },
    { offset: -5, expected: '-05:00' },
    { offset: 5.5, expected: '+05:30' },
    { offset: -5.5, expected: '-05:30' },
    { offset: -0.5, expected: '-00:30' },
    { offset: 5.75, expected: '+05:45' },
  ])('formats offset $offset as $expected', ({ offset, expected }) => {
    expect(timeZoneOffsetString(offset)).toBe(expected)
  })
})

describe('useTimeSeries non-GMT timeZone parsing', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it.each([
    {
      piTimeZone: '-5.0',
      expectedOffset: '-05:00',
      expectedIso: '2025-01-01T17:00:00.000Z',
    },
    {
      piTimeZone: '5.5',
      expectedOffset: '+05:30',
      expectedIso: '2025-01-01T06:30:00.000Z',
    },
    {
      piTimeZone: '-5.5',
      expectedOffset: '-05:30',
      expectedIso: '2025-01-01T17:30:00.000Z',
    },
    {
      piTimeZone: '-0.5',
      expectedOffset: '-00:30',
      expectedIso: '2025-01-01T12:30:00.000Z',
    },
    {
      piTimeZone: undefined,
      expectedOffset: 'Z',
      expectedIso: '2025-01-01T12:00:00.000Z',
    },
  ])(
    'parses PI response dates accurately for timeZone=$piTimeZone',
    ({ piTimeZone, expectedOffset, expectedIso }) => {
      const response: TimeSeriesResponse = {
        version: '1.32',
        timeZone: piTimeZone,
        timeSeries: [
          {
            header: {
              stationName: 'Station',
              parameterId: 'level',
              moduleInstanceId: 'module',
              missVal: '-999',
              startDate: { date: '2025-01-01', time: '12:00:00' },
              endDate: { date: '2025-01-01', time: '12:00:00' },
            },
            events: [
              { date: '2025-01-01', time: '12:00:00', value: '42', flag: '0' },
            ],
          },
        ],
      }

      mocks.usePiTimeSeries.mockReturnValue({
        entries: ref({}),
        responses: ref({ seriesA: response }),
        loading: computed(() => false),
        refreshing: computed(() => false),
        loadingKeys: computed(() => []),
        requestRefresh: vi.fn(),
        pauseRefresh: vi.fn(),
        resumeRefresh: vi.fn(),
      })

      const scope = effectScope()
      const { series } = scope.run(() =>
        useTimeSeries(
          [{ key: 'seriesA', request: '/timeseries?test=true' }],
          {},
        ),
      )!

      const parsed = series.value.seriesA
      expect(parsed.header.timeZone).toBe(expectedOffset)
      expect(parsed.start?.toISOString()).toBe(expectedIso)
      expect(parsed.end?.toISOString()).toBe(expectedIso)
      expect(parsed.data?.[0].x.toISOString()).toBe(expectedIso)
      scope.stop()
    },
  )
})

describe('tableDataToTimeSeries and postTimeSeriesEdit timezone consistency', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it.each([
    { piTimeZone: '-5.0', localDate: '2025-01-01', localTime: '12:00:00' },
    { piTimeZone: '5.5', localDate: '2025-01-01', localTime: '12:00:00' },
    { piTimeZone: '2.0', localDate: '2025-06-15', localTime: '00:30:00' },
  ])(
    'preserves exact event instant when editing non-GMT series (timeZone=$piTimeZone)',
    async ({ piTimeZone, localDate, localTime }) => {
      const response: TimeSeriesResponse = {
        version: '1.32',
        timeZone: piTimeZone,
        timeSeries: [
          {
            header: {
              stationName: 'Station',
              parameterId: 'level',
              moduleInstanceId: 'module',
              missVal: '-999',
              startDate: { date: localDate, time: localTime },
              endDate: { date: localDate, time: localTime },
            },
            events: [
              { date: localDate, time: localTime, value: '10', flag: '0' },
            ],
          },
        ],
      }

      mocks.usePiTimeSeries.mockReturnValue({
        entries: ref({}),
        responses: ref({ seriesA: response }),
        loading: computed(() => false),
        refreshing: computed(() => false),
        loadingKeys: computed(() => []),
        requestRefresh: vi.fn(),
        pauseRefresh: vi.fn(),
        resumeRefresh: vi.fn(),
      })

      const scope = effectScope()
      const { series } = scope.run(() =>
        useTimeSeries(
          [
            {
              key: 'seriesA',
              request: '/timeseries?test=true',
              editRequest: '/timeseries/edit?timeSeriesSetIndex=1',
            },
          ],
          {},
        ),
      )!

      const parsedSeries = series.value.seriesA
      const originalInstant = parsedSeries.data![0].x

      const editedEventsBySeries = tableDataToTimeSeries(
        [
          {
            date: originalInstant,
            seriesA: { y: 15, flag: '2', comment: 'edited' },
          },
        ],
        ['seriesA'],
      )

      const requests: ActionRequest[] = [
        {
          key: 'seriesA',
          request: '/timeseries?test=true',
          editRequest: '/timeseries/edit?timeSeriesSetIndex=1',
        },
      ]

      mocks.postTimeSeriesEdit.mockResolvedValue('uploaded')

      await postTimeSeriesEdit(
        'https://example.org/FewsWebServices',
        requests,
        editedEventsBySeries,
        parsedSeries.header.version ?? '',
        parsedSeries.header.timeZone ?? '',
      )

      expect(mocks.postTimeSeriesEdit).toHaveBeenCalledTimes(1)
      const [url, payload] = mocks.postTimeSeriesEdit.mock.calls[0]
      expect(url).toBe(
        'https://example.org/FewsWebServices/timeseries/edit?timeSeriesSetIndex=1',
      )
      expect(payload.version).toBe('1.32')
      expect(payload.timeZone).toBe('0.0')

      const postedEvent = payload.timeSeries[0].events[0]
      const roundTrippedInstant = convertFewsPiDateTimeToJsDate(
        postedEvent,
        timeZoneOffsetString(+payload.timeZone),
      )
      expect(roundTrippedInstant.getTime()).toBe(originalInstant.getTime())
      scope.stop()
    },
  )
})
