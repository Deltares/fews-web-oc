import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import type { Layer } from '@deltares/fews-wms-requests'
import {
  formatLocationValue,
  isLocationLayer,
  useLayerLocationValues,
} from '@/services/useLayerLocationValues'

vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => async (request: Request) => request,
}))

const baseUrl = 'http://fews/FewsWebServices'

const capabilities = {
  name: 'IRC_Provincies',
  onlyGrids: false,
  keywordList: [
    {
      parameterId: 'P',
      locationId: 'PV24',
      moduleInstanceId: 'IRC_Provincies_average',
    },
  ],
} as unknown as Layer

const locationsResponse = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [] },
      properties: {
        locationId: 'PV24',
        locationName: 'Flevoland',
        lat: '52.5',
        lon: '5.5',
      },
    },
    {
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [] },
      properties: {
        locationId: 'PV20',
        locationName: 'Zuid-Holland',
        lat: '52.0',
        lon: '4.5',
      },
    },
  ],
}

const locations = locationsResponse.features.map((f) => f.properties)

const timeSeriesResponse = {
  timeSeries: [
    {
      header: { locationId: 'PV24', missVal: '-999.0', units: 'mm' },
      events: [
        { date: '2026-12-08', time: '10:00:00', value: '1.25' },
        { date: '2026-12-08', time: '11:00:00', value: '-999.0' },
      ],
    },
    {
      header: { locationId: 'PV20', missVal: '-999.0', units: 'mm' },
      events: [
        { date: '2026-12-08', time: '10:00:00', value: '3' },
        { date: '2026-12-08', time: '11:00:00', value: '4.04' },
      ],
    },
  ],
}

function stubFetch() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : input.toString())
    const body = url.pathname.endsWith('/locations')
      ? locationsResponse
      : timeSeriesResponse
    return new Response(JSON.stringify(body), {
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function requestedUrls(fetchMock: ReturnType<typeof stubFetch>): URL[] {
  return fetchMock.mock.calls.map(
    ([input]) =>
      new URL(input instanceof Request ? input.url : input.toString()),
  )
}

async function flush() {
  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await nextTick()
  }
}

const times = [
  new Date('2026-12-08T10:00:00Z'),
  new Date('2026-12-08T11:00:00Z'),
]

describe('useLayerLocationValues', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('treats only layers that are not grid-only as location layers', () => {
    expect(isLocationLayer(capabilities)).toBe(true)
    expect(isLocationLayer({ onlyGrids: true } as Layer)).toBe(false)
    expect(isLocationLayer({} as Layer)).toBe(false)
    expect(isLocationLayer(undefined)).toBe(false)
  })

  it('formats values with at most one decimal', () => {
    expect(formatLocationValue(4.04)).toBe((4).toLocaleString())
    expect(formatLocationValue(1.25)).toBe((1.3).toLocaleString())
  })

  it('gives the values at the selected date as label points', async () => {
    const fetchMock = stubFetch()
    const selectedDate = ref(times[0])

    const { geojson } = useLayerLocationValues(baseUrl, {
      layerName: 'IRC_Provincies',
      locations,
      layerCapabilities: capabilities,
      times,
      selectedDate,
      aggregationLabel: '1 day',
      enabled: true,
    })
    await flush()

    expect(geojson.value.features.map((f) => f.properties)).toEqual([
      expect.objectContaining({ locationId: 'PV24', value: 1.25 }),
      expect.objectContaining({ locationId: 'PV20', value: 3 }),
    ])
    expect(geojson.value.features[0].geometry.coordinates).toEqual([5.5, 52.5])

    // Moving the slider is a lookup: no new requests, missing values are
    // left out.
    const requestCount = fetchMock.mock.calls.length
    selectedDate.value = times[1]
    await flush()
    expect(fetchMock.mock.calls.length).toBe(requestCount)
    expect(geojson.value.features.map((f) => f.properties.locationId)).toEqual([
      'PV20',
    ])
  })

  it('requests the series of the layer, starting one window earlier', async () => {
    const fetchMock = stubFetch()

    useLayerLocationValues(baseUrl, {
      layerName: 'IRC_Provincies',
      locations,
      layerCapabilities: capabilities,
      times,
      selectedDate: times[0],
      aggregationLabel: '1 day',
      taskRunId: 'SA1_2',
      enabled: true,
    })
    await flush()

    const urls = requestedUrls(fetchMock)
    const series = urls.find((u) => u.pathname.endsWith('/timeseries'))
    expect(series?.searchParams.get('layerId')).toBe('IRC_Provincies')
    expect(series?.searchParams.get('aggregation')).toBe('1 day')
    expect(series?.searchParams.get('moduleInstanceIds')).toBe(
      'IRC_Provincies_average',
    )
    expect(series?.searchParams.get('parameterIds')).toBe('P')
    expect(series?.searchParams.get('taskRunIds')).toBe('SA1_2')
    expect(series?.searchParams.get('startTime')).toBe(
      '2026-12-07T10:00:00.000Z',
    )
    expect(series?.searchParams.get('endTime')).toBe('2026-12-08T11:00:00.000Z')
  })

  it('does not extend the start time for "to Display Time"', async () => {
    const fetchMock = stubFetch()

    useLayerLocationValues(baseUrl, {
      layerName: 'IRC_Provincies',
      locations,
      layerCapabilities: capabilities,
      times,
      selectedDate: times[0],
      aggregationLabel: 'to Display Time',
      enabled: true,
    })
    await flush()

    const series = requestedUrls(fetchMock).find((u) =>
      u.pathname.endsWith('/timeseries'),
    )
    expect(series?.searchParams.get('aggregation')).toBe('to Display Time')
    expect(series?.searchParams.get('startTime')).toBe(
      '2026-12-08T10:00:00.000Z',
    )
  })

  it('does not request anything when disabled or for grid layers', async () => {
    const fetchMock = stubFetch()

    const disabled = useLayerLocationValues(baseUrl, {
      layerName: 'IRC_Provincies',
      locations,
      layerCapabilities: capabilities,
      times,
      selectedDate: times[0],
      aggregationLabel: undefined,
      enabled: false,
    })
    const grid = useLayerLocationValues(baseUrl, {
      layerName: 'KNMI_IRC',
      locations,
      layerCapabilities: { onlyGrids: true } as Layer,
      times,
      selectedDate: times[0],
      aggregationLabel: undefined,
      enabled: true,
    })
    await flush()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(disabled.geojson.value.features).toEqual([])
    expect(grid.geojson.value.features).toEqual([])
  })
})
