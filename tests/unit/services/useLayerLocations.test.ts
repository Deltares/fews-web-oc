import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useLayerLocations } from '@/services/useLayerLocations'

vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => async (request: Request) => request,
}))

const baseUrl = 'http://fews/FewsWebServices'

const locationsResponse = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [5, 52],
            [6, 52],
            [6, 53],
            [5, 52],
          ],
        ],
      },
      properties: { locationId: 'PV24', locationName: 'Flevoland' },
    },
  ],
}

function stubFetch() {
  const fetchMock = vi.fn(
    async () =>
      new Response(JSON.stringify(locationsResponse), {
        headers: { 'Content-Type': 'application/json' },
      }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function requestedUrl(fetchMock: ReturnType<typeof stubFetch>, call = 0) {
  const input = fetchMock.mock.calls[call][0] as RequestInfo | URL
  return new URL(input instanceof Request ? input.url : input.toString())
}

async function flush() {
  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await nextTick()
  }
}

describe('useLayerLocations', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads the locations of a layer as GeoJSON', async () => {
    const fetchMock = stubFetch()

    const { geojson, locations } = useLayerLocations(
      baseUrl,
      'IRC_Provincies',
      { showAttributes: true },
    )
    await flush()

    const url = requestedUrl(fetchMock)
    expect(url.pathname).toMatch(/\/locations$/)
    expect(url.searchParams.get('layerId')).toBe('IRC_Provincies')
    expect(url.searchParams.get('documentFormat')).toBe('GEO_JSON')
    expect(url.searchParams.get('showAttributes')).toBe('true')
    expect(geojson.value.features).toHaveLength(1)
    expect(locations.value.map((l) => l.locationId)).toEqual(['PV24'])
  })

  it('loads nothing without a layer, and clears on layer removal', async () => {
    const fetchMock = stubFetch()
    const layerName = ref<string | undefined>(undefined)

    const { locations } = useLayerLocations(baseUrl, layerName)
    await flush()
    expect(fetchMock).not.toHaveBeenCalled()

    layerName.value = 'IRC_Provincies'
    await flush()
    expect(locations.value).toHaveLength(1)

    layerName.value = undefined
    await flush()
    expect(locations.value).toEqual([])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
