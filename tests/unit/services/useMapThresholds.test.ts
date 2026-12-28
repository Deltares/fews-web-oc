// @vitest-environment jsdom
import {
  PiWebserviceProvider,
  type Location,
  type TopologyThresholdNode,
} from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  resetHostRefreshContext,
  resetHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type { Feature, FeatureCollection, Point } from 'geojson'
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { getLocationCategory } from '@/lib/map/locations'
import { useFilterLocations } from '@/services/useFilterLocations'
import { useMapThresholds } from '@/services/useMapThresholds'
import { useWarningLevelsStore } from '@/stores/warningLevels'

vi.mock('@/lib/fews-config', () => ({
  getResourcesIconsUrl: (resource: string) =>
    `https://example.test/${resource}`,
}))

const levels = [
  { id: 'none', name: 'None', severity: 0, icon: 'none.svg' },
  { id: 'dry', name: 'Dry', severity: 0 },
  { id: 'low', name: 'Low', severity: 1, icon: 'low.svg' },
  { id: 'high', name: 'High', severity: 2, icon: 'high.svg' },
  { id: 'same', name: 'Same', severity: 2, icon: 'same.svg' },
  { id: 'plain', name: 'Plain', severity: 3 },
]

type Crossings = [locationId: string, levelId: string][]

/** A location as the locations request gives it, crossing the level or not */
function location(id: string, levelId?: string): Feature<Point, Location> {
  const level = levels.find((level) => level.id === levelId)
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [5, 52] },
    properties: {
      locationId: id,
      iconName: 'gauge.svg',
      ...(level && {
        thresholdSeverity: level.severity,
        ...(level.icon && { thresholdIconName: level.icon }),
      }),
    } as Location,
  }
}

let locationsAnswer: Feature<Point, Location>[]
let crossingsAnswer: Crossings
let failing: 'thresholds' | 'locations' | undefined
let isCountOnly: boolean
let pinia: Pinia
let scope: EffectScope
let systemTick = ref<Date>()
const getLocations = vi.fn()

beforeEach(() => {
  failing = undefined
  isCountOnly = false
  getLocations.mockReset()
  getLocations.mockImplementation(async () => {
    if (failing === 'locations') throw new Error('no locations')
    return structuredClone({
      type: 'FeatureCollection',
      features: locationsAnswer,
    })
  })
  vi.spyOn(PiWebserviceProvider.prototype, 'getLocations').mockImplementation(
    getLocations,
  )
  vi.spyOn(
    PiWebserviceProvider.prototype,
    'getTopologyThresholds',
  ).mockImplementation(async () => {
    if (failing === 'thresholds') throw new Error('no thresholds')
    const node = {
      id: 'node',
      filterLocationsCount: new Set(crossingsAnswer.map(([id]) => id)).size,
      levelThresholdWarningLevels: levels,
      levelThresholdCrossings: isCountOnly
        ? undefined
        : crossingsAnswer.map(([locationId, levelId]) => ({
            locationId,
            parameterId: 'H',
            warningLevelId: levelId,
            severity: levels.find((level) => level.id === levelId)!.severity,
          })),
    } as unknown as TopologyThresholdNode
    return { topologyNodes: [node] }
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  provideHostWebserviceContext({
    getBaseUrl: () => 'https://example.test/FewsWebServices',
    getAuthorizationHeaders: async () => new Headers(),
  })
  systemTick = ref<Date>()
  provideHostRefreshContext({ systemTick })
  pinia = createPinia()
  setActivePinia(pinia)
  scope = effectScope()
})

afterEach(() => {
  scope.stop()
  disposePinia(pinia)
  resetHostWebserviceContext()
  resetHostRefreshContext()
  vi.restoreAllMocks()
})

async function flush() {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve))
    await nextTick()
  }
}

async function refreshOverview(crossings: Crossings) {
  crossingsAnswer = crossings
  systemTick.value = new Date((systemTick.value?.getTime() ?? 0) + 60_000)
  await flush()
}

async function setup(
  locations: Feature<Point, Location>[],
  crossings: Crossings,
  mapNodeId: string | null = 'node',
  filters = ['filter'],
  followsLevels = true,
) {
  locationsAnswer = locations
  crossingsAnswer = crossings
  const store = useWarningLevelsStore()
  store.setTopologyNodeId('node')
  const filterIds = ref(filters)
  const map = scope.run(() => {
    const filter = useFilterLocations('https://example.test', filterIds)
    const thresholds = useMapThresholds({
      geojson: filter.geojson,
      isLoading: filter.isLoading,
      hasFailed: () => !!filter.error.value,
      answeredAt: filter.answeredAt,
      nodeId: () => mapNodeId ?? undefined,
      refreshLocations: filter.refresh,
      followsLevels,
    })
    return {
      ...thresholds,
      answer: filter.geojson,
      refreshLocations: filter.refresh,
      filterIds,
    }
  })!
  await flush()

  const marker = (id: string) => {
    const { properties } = map.geojson.value.features.find(
      (f) => f.properties.locationId === id,
    )!
    return properties.thresholdIconName ?? properties.iconName
  }
  const shown = () => map.thresholdFilter.value?.locationIds
  return { ...map, store, marker, shown }
}

describe('the markers follow the overview', () => {
  it('changes with a new and with an ended crossing', async () => {
    const map = await setup(
      [location('a', 'low'), location('b')],
      [['a', 'low']],
    )
    expect(map.marker('a')).toBe('low.svg')
    expect(map.marker('b')).toBe('gauge.svg')

    await refreshOverview([['b', 'high']])

    expect(map.marker('a')).toBe('gauge.svg')
    expect(map.marker('b')).toBe('high.svg')
    // Nothing is unknown to the map, so the locations are not asked again
    expect(getLocations).toHaveBeenCalledTimes(1)
  })

  it('takes the highest crossing of a location', async () => {
    const map = await setup(
      [location('a')],
      [
        ['a', 'low'],
        ['a', 'high'],
      ],
    )
    expect(map.marker('a')).toBe('high.svg')
  })

  it('keeps the icon of the location for a level without an icon', async () => {
    const map = await setup([location('a', 'low')], [['a', 'plain']])
    expect(map.marker('a')).toBe('gauge.svg')
    map.store.selectedWarningLevelIds = ['plain']
    expect(map.marker('a')).toBe('gauge.svg')
  })

  it('keeps a location in its kind whatever the level filter', async () => {
    const map = await setup([location('a', 'low')], [['a', 'low']])
    const category = () => getLocationCategory(map.geojson.value.features[0])
    const before = category()

    map.store.selectedWarningLevelIds = ['low']
    expect(category()).toBe(before)
    map.store.selectedWarningLevelIds = []
    expect(category()).toBe(before)
    expect(before).not.toContain('low')
  })

  it('keeps the last icons when a refresh of the overview fails', async () => {
    const map = await setup([location('a')], [['a', 'high']])
    failing = 'thresholds'
    await refreshOverview([])
    expect(map.marker('a')).toBe('high.svg')
  })

  it('keeps the icons of the locations request without an overview', async () => {
    failing = 'thresholds'
    const map = await setup([location('a', 'low')], [])
    expect(map.marker('a')).toBe('low.svg')
  })

  it('does not send the same features again', async () => {
    const ids = Array.from({ length: 5000 }, (_, i) => `location-${i}`)
    const crossings: Crossings = ids.slice(0, 500).map((id) => [id, 'high'])
    const map = await setup(
      ids.map((id) => location(id)),
      crossings,
    )
    map.store.selectedWarningLevelIds = ['high']
    const geojson = map.geojson.value
    const filter = map.thresholdFilter.value
    expect(filter?.locationIds).toHaveLength(500)

    const start = performance.now()
    await refreshOverview([...crossings])
    expect(map.geojson.value).toBe(geojson)
    expect(map.thresholdFilter.value).toBe(filter)
    console.info(
      `Refresh of 5000 locations without a change: ${Math.round(performance.now() - start)} ms`,
    )

    await refreshOverview(crossings.slice(1))
    expect(map.geojson.value).not.toBe(geojson)
  })
})

describe('the level filter', () => {
  it('tells levels of equal severity apart', async () => {
    const map = await setup(
      [location('a'), location('b')],
      [
        ['a', 'high'],
        ['b', 'same'],
      ],
    )
    map.store.selectedWarningLevelIds = ['same']
    expect(map.shown()).toEqual(['b'])
  })

  // a crosses high, b crosses low, c has no threshold, d has severity 0
  const locations = [
    location('a', 'high'),
    location('b'),
    location('c'),
    location('d', 'none'),
  ]
  const crossings: Crossings = [
    ['a', 'high'],
    ['b', 'low'],
  ]

  it.each([
    ['alone', ['none'], ['c', 'd']],
    ['with another level', ['none', 'low'], ['b', 'c', 'd']],
    ['twice', ['none', 'dry'], ['c', 'd']],
  ])(
    'shows the locations without a crossing for severity 0 %s',
    async (_name, selected, expected) => {
      const map = await setup(locations, crossings)
      map.store.selectedWarningLevelIds = selected
      expect(map.shown()).toEqual(expected)
    },
  )

  it('leaves out an ended crossing that the locations still have', async () => {
    const map = await setup(locations, [['b', 'low']])
    map.store.selectedWarningLevelIds = ['none']
    expect(map.shown()).toEqual(['a', 'c', 'd'])
  })

  it.each(['other', null])(
    'is not taken over by a map of another node or of none: %s',
    async (nodeId) => {
      const map = await setup(
        [location('a', 'low'), location('b')],
        [['b', 'high']],
        nodeId,
      )
      map.store.selectedWarningLevelIds = ['high']
      expect(map.shown()).toBeUndefined()
      expect(map.geojson.value).toBe(map.answer.value)
    },
  )
})

describe('an overview that names a location the map does not have', () => {
  const locations = [location('a', 'low'), location('b', 'high'), location('c')]

  it('keeps the colour of a location it does not list', async () => {
    const map = await setup(locations, [
      ['unknown', 'high'],
      ['c', 'low'],
    ])
    expect(map.marker('a')).toBe('low.svg')
    expect(map.marker('b')).toBe('high.svg')
    expect(map.marker('c')).toBe('low.svg')
    expect(getLocations).toHaveBeenCalledTimes(1)
  })

  it('does not show a crossing location of either answer for severity 0', async () => {
    // a is listed, b only crosses according to the locations request
    const map = await setup(locations, [
      ['unknown', 'high'],
      ['a', 'low'],
    ])
    map.store.selectedWarningLevelIds = ['none']
    expect(map.shown()).toEqual(['c'])
  })

  it('matches those locations by severity in the level filter', async () => {
    const map = await setup(locations, [
      ['unknown', 'high'],
      ['a', 'low'],
    ])
    map.store.selectedWarningLevelIds = ['high']
    // Not a, which the overview lists with another level
    expect(map.shown()).toEqual(['b'])
  })

  it('asks the locations again only when the crossings change', async () => {
    const map = await setup(locations, [['unknown', 'high']])
    await refreshOverview([['unknown', 'high']])
    expect(getLocations).toHaveBeenCalledTimes(1)

    const answer = map.answer.value
    await refreshOverview([['unknown', 'low']])
    expect(getLocations).toHaveBeenCalledTimes(2)
    // The same answer is not a new one
    expect(map.answer.value).toBe(answer)

    locationsAnswer = [location('a'), location('b', 'high'), location('c')]
    await refreshOverview([['unknown', 'high']])
    expect(getLocations).toHaveBeenCalledTimes(3)
    expect(map.marker('a')).toBe('gauge.svg')
  })

  it('keeps the locations when asking again fails', async () => {
    const map = await setup(locations, [['unknown', 'high']])
    const answer = map.answer.value
    failing = 'locations'
    await refreshOverview([['unknown', 'low']])
    expect(getLocations).toHaveBeenCalledTimes(2)
    expect(map.answer.value).toBe(answer)
    expect(map.marker('b')).toBe('high.svg')
  })

  it('keeps the locations while asking again, one request at a time', async () => {
    const map = await setup(locations, [['unknown', 'high']])
    const answers: (() => void)[] = []
    getLocations.mockImplementation(
      () =>
        new Promise((resolve) =>
          answers.push(() =>
            resolve({ type: 'FeatureCollection', features: [location('a')] }),
          ),
        ),
    )
    await refreshOverview([['unknown', 'low']])
    await refreshOverview([['unknown', 'same']])
    expect(answers).toHaveLength(1)
    expect(map.answer.value.features).toHaveLength(3)

    answers[0]()
    await flush()
    expect(answers).toHaveLength(2)
    answers[1]()
    await flush()
    expect(map.answer.value.features).toHaveLength(1)
  })

  it('lets the overview decide once each of its ids is on the map', async () => {
    const map = await setup(locations, [['a', 'low']])
    expect(map.marker('b')).toBe('gauge.svg')
    expect(getLocations).toHaveBeenCalledTimes(1)
  })
})

describe('a locations request that fails', () => {
  const locations = [location('a', 'low'), location('b'), location('c')]

  it('is tried again at the next refresh, with the crossings the same', async () => {
    const map = await setup(locations, [['unknown', 'high']])
    failing = 'locations'
    await refreshOverview([['unknown', 'low']])
    expect(getLocations).toHaveBeenCalledTimes(2)

    failing = undefined
    locationsAnswer = [location('a'), location('b', 'high')]
    await refreshOverview([['unknown', 'low']])
    expect(getLocations).toHaveBeenCalledTimes(3)
    expect(map.marker('b')).toBe('high.svg')

    // Now that it has been answered, not again
    await refreshOverview([['unknown', 'low']])
    expect(getLocations).toHaveBeenCalledTimes(3)
  })

  it('clears nothing while a filter is missing, and recovers', async () => {
    let isBroken = true
    getLocations.mockImplementation(async ({ filterId }) => {
      if (filterId === 'other' && isBroken) throw new Error('no locations')
      return structuredClone({
        type: 'FeatureCollection',
        features:
          filterId === 'filter' ? [location('a', 'low')] : [location('b')],
      })
    })
    const map = await setup([], [], 'node', ['filter', 'other'])
    // The overview lists nothing, but the locations are not all there
    expect(map.marker('a')).toBe('low.svg')

    isBroken = false
    await refreshOverview([])
    expect(map.answer.value.features).toHaveLength(2)
    expect(map.marker('a')).toBe('gauge.svg')

    const requests = getLocations.mock.calls.length
    await refreshOverview([])
    expect(getLocations).toHaveBeenCalledTimes(requests)
  })

  it('does not put the answer of an earlier node on the map', async () => {
    const map = await setup(locations, [['unknown', 'high']])
    const answers: (() => void)[] = []
    getLocations.mockImplementationOnce(
      () =>
        new Promise((resolve) =>
          answers.push(() =>
            resolve({
              type: 'FeatureCollection',
              features: [location('late')],
            }),
          ),
        ),
    )
    await refreshOverview([['unknown', 'low']])
    expect(answers).toHaveLength(1)

    locationsAnswer = [location('z')]
    map.filterIds.value = ['another']
    await flush()
    answers[0]()
    await flush()

    expect(
      map.answer.value.features.map((f) => f.properties.locationId),
    ).toEqual(['z'])
  })
})

describe('what was decided about a location', () => {
  const locations = [location('a', 'high'), location('b')]

  it('stays when the overview stops naming each location', async () => {
    const map = await setup(locations, [['b', 'low']])
    expect(map.marker('a')).toBe('gauge.svg')

    failing = 'locations'
    await refreshOverview([['unknown', 'low']])

    expect(getLocations).toHaveBeenCalledTimes(2)
    expect(map.marker('a')).toBe('gauge.svg')
    map.store.selectedWarningLevelIds = ['high']
    expect(map.shown()).toEqual([])
  })

  it('gives way to a new locations answer, also an equal one', async () => {
    const map = await setup(locations, [['b', 'low']])
    expect(map.marker('a')).toBe('gauge.svg')

    await new Promise((resolve) => setTimeout(resolve, 5))
    await refreshOverview([['unknown', 'low']])

    expect(map.marker('a')).toBe('high.svg')
  })

  it('does not take a crossing from locations newer than a stale overview', async () => {
    const map = await setup([location('a'), location('b')], [['a', 'low']])
    failing = 'thresholds'
    await refreshOverview([['a', 'low']])

    await new Promise((resolve) => setTimeout(resolve, 5))
    locationsAnswer = [location('a'), location('b', 'high')]
    await map.refreshLocations()
    await flush()

    expect(map.marker('b')).toBe('high.svg')
    expect(map.marker('a')).toBe('low.svg')
  })
})

/** So that the next answer is later than the one before it */
const later = () => new Promise((resolve) => setTimeout(resolve, 5))

describe('a stale overview and locations answered after it', () => {
  it('does not lower a higher crossing of the locations', async () => {
    const map = await setup([location('a')], [['a', 'low']])
    failing = 'thresholds'
    await refreshOverview([['a', 'low']])
    expect(map.marker('a')).toBe('low.svg')

    await later()
    locationsAnswer = [location('a', 'high')]
    await map.refreshLocations()
    await flush()

    expect(map.marker('a')).toBe('high.svg')
    map.store.selectedWarningLevelIds = ['high']
    expect(map.shown()).toEqual(['a'])
    map.store.selectedWarningLevelIds = ['low']
    expect(map.shown()).toEqual(['a'])
  })

  it('still raises a lower crossing of the locations', async () => {
    const map = await setup([location('a')], [['a', 'high']])
    failing = 'thresholds'
    await refreshOverview([['a', 'high']])

    await later()
    locationsAnswer = [location('a', 'low')]
    await map.refreshLocations()
    await flush()

    expect(map.marker('a')).toBe('high.svg')
  })
})

describe('a filter that fails', () => {
  /** What the filters answer; undefined fails */
  let answers: Record<string, Feature<Point, Location>[] | undefined>

  beforeEach(() => {
    getLocations.mockImplementation(async ({ filterId }) => {
      const features = answers[filterId]
      if (!features) throw new Error('no locations')
      return structuredClone({ type: 'FeatureCollection', features })
    })
  })

  it('does not hold back what the other filters answer', async () => {
    answers = { filter: [location('a', 'low'), location('b')] }
    const map = await setup([], [], 'node', ['filter', 'broken'])
    expect(map.marker('a')).toBe('low.svg')

    answers.filter = [location('a'), location('b', 'high')]
    await refreshOverview([])

    expect(map.marker('a')).toBe('gauge.svg')
    expect(map.marker('b')).toBe('high.svg')
  })

  it('keeps its last answer, which does not count as a new one', async () => {
    answers = { filter: [location('a')], other: [location('b', 'high')] }
    const map = await setup([], [], 'node', ['filter', 'other'])
    await later()
    await refreshOverview([])
    expect(map.marker('b')).toBe('gauge.svg')

    failing = 'thresholds'
    await refreshOverview([])
    await later()
    answers.other = undefined
    await map.refreshLocations()
    await flush()

    expect(map.answer.value.features).toHaveLength(2)
    expect(map.marker('b')).toBe('gauge.svg')
  })
})

describe('locations older than the first overview', () => {
  const locations = [location('a'), location('b', 'high')]

  it('are asked again when they miss one of its locations', async () => {
    failing = 'thresholds'
    const map = await setup(locations, [])
    const now = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(now + 3_600_000)
    failing = undefined
    locationsAnswer = [location('a', 'high'), location('b')]

    await refreshOverview([['unknown', 'high']])

    expect(getLocations).toHaveBeenCalledTimes(2)
    expect(map.marker('a')).toBe('high.svg')

    await refreshOverview([['unknown', 'high']])
    expect(getLocations).toHaveBeenCalledTimes(2)
  })

  it('are not asked again when they have each of its locations', async () => {
    failing = 'thresholds'
    await setup(locations, [])
    const now = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(now + 3_600_000)
    failing = undefined

    await refreshOverview([['a', 'high']])

    expect(getLocations).toHaveBeenCalledTimes(1)
  })
})

describe('an overview that changes to a count only', () => {
  it('asks the locations again, for what it had cleared', async () => {
    const map = await setup(
      [location('a', 'high'), location('b')],
      [['b', 'low']],
    )
    expect(map.marker('a')).toBe('gauge.svg')

    await later()
    isCountOnly = true
    await refreshOverview([['b', 'low']])

    expect(getLocations).toHaveBeenCalledTimes(2)
    expect(map.marker('a')).toBe('high.svg')

    await refreshOverview([['b', 'low']])
    expect(getLocations).toHaveBeenCalledTimes(2)
  })

  it('asks them again when there is another number of crossings', async () => {
    isCountOnly = true
    await setup([location('a', 'high'), location('b')], [['a', 'high']])
    const before = getLocations.mock.calls.length

    await refreshOverview([
      ['a', 'high'],
      ['b', 'low'],
    ])

    expect(getLocations).toHaveBeenCalledTimes(before + 1)
  })
})

describe('a map that does not follow the level filter', () => {
  it('has the icons of the overview, but no filter', async () => {
    const map = await setup(
      [location('a'), location('b')],
      [
        ['a', 'high'],
        ['b', 'low'],
      ],
      'node',
      ['filter'],
      false,
    )
    map.store.selectedWarningLevelIds = ['high']
    await nextTick()

    expect(map.marker('a')).toBe('high.svg')
    expect(map.shown()).toBeUndefined()
    // So the overview does not say that the map is filtered
    expect(map.store.isMapFiltered).toBe(false)
  })

  it('tells the overview while a map does follow it', async () => {
    const map = await setup([location('a')], [['a', 'high']])
    expect(map.store.isMapFiltered).toBe(false)
    map.store.selectedWarningLevelIds = ['high']
    expect(map.store.isMapFiltered).toBe(true)
    map.store.clearLevels()
    expect(map.store.isMapFiltered).toBe(false)

    map.store.selectedWarningLevelIds = ['high']
    scope.stop()
    expect(map.store.isMapFiltered).toBe(false)
  })
})

describe('the location to show on the map', () => {
  it('is the one of the pressed row, only for the map of the overview', async () => {
    const map = await setup([location('a')], [['a', 'high']])
    map.store.showOnMap('a')
    const first = map.shownLocation.value
    expect(first).toEqual({ locationId: 'a' })
    // Again, after the map has moved away
    map.store.showOnMap('a')
    expect(map.shownLocation.value).not.toBe(first)

    map.store.setTopologyNodeId('other')
    expect(map.shownLocation.value).toBeUndefined()
    expect(map.store.shownOnMap).toBeUndefined()
  })
})
