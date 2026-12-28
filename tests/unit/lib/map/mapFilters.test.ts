import { describe, expect, it } from 'vite-plus/test'
import {
  getMapFilterStatus,
  isMapFiltered,
  type FilteredLocation,
  type MapFilters,
} from '@/lib/map'
import { getFilterTexts, getLevelText } from '@/lib/map/filterText'
import en from '@/locales/en.json'

function location(
  id: string,
  overrides: Partial<FilteredLocation> = {},
): FilteredLocation {
  return {
    id,
    kind: 'gauges',
    isCrossing: true,
    minZoom: 0,
    maxZoom: Infinity,
    ...overrides,
  }
}

const locations = [
  location('a'),
  location('b'),
  location('c', { kind: 'weirs' }),
  location('d', { kind: 'weirs', isCrossing: false }),
]

const nothing: MapFilters = {
  showLocations: true,
  hiddenKinds: [],
  hideOthers: false,
  zoom: 8,
  selectedLocationIds: [],
}

const getStatus = (filters: Partial<MapFilters>, of = locations) =>
  getMapFilterStatus(of, { ...nothing, ...filters })

/** With the English texts, without the plural forms of vue-i18n */
function translate(
  key: string,
  named: Record<string, unknown>,
  plural?: number,
) {
  const text = en.mapFilters[key.split('.')[1] as keyof typeof en.mapFilters]
  const forms = text.split(' | ')
  const form = plural === 1 ? forms[0] : forms.at(-1)!
  return form.replace(/\{(\w+)\}/g, (_, name) => String(named[name]))
}

describe('what the filters leave out of the map', () => {
  it('is nothing without a filter', () => {
    const status = getStatus({})
    expect(status.hiddenCrossings).toBe(0)
    expect(isMapFiltered(status)).toBe(false)
  })

  it('does not count a dimmed location as hidden', () => {
    const status = getStatus({ levelLocationIds: ['a'] })
    expect(status.hiddenCrossings).toBe(0)
    expect(status.level).toEqual({ shown: 1, total: 3 })
    expect(isMapFiltered(status)).toBe(true)
  })

  it('counts the crossings of other levels when these are hidden', () => {
    const status = getStatus({ levelLocationIds: ['a'], hideOthers: true })
    expect(status.hiddenCrossings).toBe(2)
  })

  it('hides nothing with only the switch and no level', () => {
    expect(isMapFiltered(getStatus({ hideOthers: true }))).toBe(false)
  })

  it('counts of all locations for a level without a crossing', () => {
    expect(getStatus({ levelLocationIds: ['a', 'd'] }).level).toEqual({
      shown: 2,
      total: 4,
    })
  })

  it('has the crossings of each kind that is off', () => {
    const status = getStatus({
      hiddenKinds: ['weirs', 'of-another-node'],
      levelLocationIds: ['a', 'c'],
    })
    expect(status.kinds).toEqual([{ id: 'weirs', crossings: 1 }])
    expect(status.hiddenCrossings).toBe(1)
    expect(status.level).toEqual({ shown: 1, total: 3 })
  })

  it('says that a kind is off also when it has no crossing', () => {
    const calm = [location('a', { isCrossing: false })]
    const status = getStatus({ hiddenKinds: ['gauges'] }, calm)
    expect(status.kinds).toEqual([{ id: 'gauges', crossings: 0 }])
    expect(isMapFiltered(status)).toBe(true)
  })

  it('has all crossings hidden with the locations off', () => {
    const status = getStatus({ showLocations: false })
    expect(status.hiddenCrossings).toBe(3)
    expect(status.locationsOff).toEqual({ crossings: 3 })
  })

  it('names the zoom range only when it hides a crossing', () => {
    const near = { minZoom: 10 }
    expect(
      getStatus({}, [location('a', near), location('b')]).outsideZoom,
    ).toEqual(['a'])
    const calm = getStatus({}, [location('a', { ...near, isCrossing: false })])
    expect(calm.outsideZoom).toEqual([])
    expect(isMapFiltered(calm)).toBe(false)
  })

  it('tells the crossings that only the zoom hides from the others', () => {
    const near = { minZoom: 10 }
    const status = getStatus({ hiddenKinds: ['weirs'] }, [
      location('a', { ...near, kind: 'weirs' }),
      location('b', near),
    ])
    expect(status.outsideZoom).toEqual(['a', 'b'])
    expect(status.onlyOutsideZoom).toEqual(['b'])
  })

  it('does not count a selected location, which is always drawn', () => {
    const status = getStatus({
      showLocations: false,
      hiddenKinds: ['gauges', 'weirs'],
      selectedLocationIds: ['a'],
    })
    expect(status.hiddenCrossings).toBe(2)
  })
})

describe('the texts of the label', () => {
  const getTexts = (filters: Partial<MapFilters>) =>
    getFilterTexts(getStatus(filters), 'Level 2', translate)

  it('has the level with what is on the map', () => {
    expect(getTexts({ levelLocationIds: ['a', 'b'] })).toEqual([
      'Level 2 · 2 of 3',
      'Level 2 · 2 of 3',
      'Level 2 · 2/3',
      '2/3',
    ])
  })

  it('starts with the hidden crossings', () => {
    expect(
      getTexts({ levelLocationIds: ['a', 'c'], hiddenKinds: ['weirs'] }),
    ).toEqual([
      '1 crossing hidden · Level 2 · 1 of 3',
      '1 crossing hidden',
      '1 hidden',
      '1',
    ])
  })

  it('has the kinds that are off when these hide no crossing', () => {
    const calm = [location('a', { isCrossing: false })]
    const status = getStatus({ hiddenKinds: ['gauges'] }, calm)
    expect(getFilterTexts(status, '', translate)).toEqual([
      '1 kind off',
      '1 kind off',
      '1 kind off',
      '1',
    ])
  })

  it('names two levels, counts more, and cuts a long name', () => {
    expect(getLevelText(['1', '2'], translate)).toBe('Level 1, 2')
    expect(getLevelText(['1', '2', '3'], translate)).toBe('3 levels')
    expect(getLevelText(['x'.repeat(60)], translate)).toBe(
      `Level ${'x'.repeat(23)}…`,
    )
  })
})
