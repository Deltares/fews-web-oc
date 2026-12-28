import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { createPinia, setActivePinia } from 'pinia'

import { getScaleId, useColourScalesStore } from '@/stores/colourScales'

vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'http://example.test/FewsWebServices' },
}))

const units: Record<string, string> = {
  rain_season: 'mm',
  rain_month: 'mm',
  snow_depth: 'cm',
}
const style = { name: 'seasonal', title: 'Seasonal' }
const id = (layerName: string) => getScaleId(layerName, style)

/** The legend requests, as layer and range */
let requests: string[]
/** Answers wait for this, for each of the display units */
let held: Record<string, Promise<void> | undefined>
let isFailing: boolean

// A made-up web service under the real requests
beforeEach(() => {
  requests = []
  held = {}
  isFailing = false
  setActivePinia(createPinia())
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    const layerName = url.searchParams.get('layers')!
    const range = url.searchParams.get('colorscalerange')
    const displayUnits = url.searchParams.get('useDisplayUnits')!
    // Only the legends: the store asks nothing else of a layer
    if (layerName) requests.push([layerName, range].filter(Boolean).join(' '))
    await held[displayUnits]
    if (isFailing) return new Response('', { status: 500 })
    const [min, max] = range ? range.split(',').map(Number) : [0, 25]
    const entry = (lowerValue: number) => ({
      lowerValue,
      color: '#0000ff',
      label: String(lowerValue),
    })
    return Response.json({
      title: `Title of ${layerName}`,
      unit: displayUnits === 'true' ? 'inch' : units[layerName],
      legend: [entry(min), entry(max)],
    })
  })
})

const add = (layerName: string, useDisplayUnits = false) =>
  useColourScalesStore().addScale(style, layerName, useDisplayUnits)

/** What the legend shows of a scale */
function shown(layerName: string) {
  const scale = useColourScalesStore().scales[id(layerName)]
  return {
    unit: scale.unit,
    top: scale.colourMap.at(-1)!.lowerValue,
    isOfRequest: scale.legendRange === scale.requestRange,
  }
}

describe('colour scales of layers that share a style', () => {
  it('keeps the unit and the title of each layer, both ways', async () => {
    const store = useColourScalesStore()
    for (const layerName of ['rain_season', 'snow_depth', 'rain_season']) {
      await add(layerName)
    }

    expect(shown('rain_season').unit).toBe('mm')
    expect(shown('snow_depth').unit).toBe('cm')
    expect(store.scales[id('snow_depth')].name).toBe('Title of snow_depth')
    expect(requests).toEqual(['rain_season', 'snow_depth'])
  })

  it('gives a layer that is opened later the legend of the chosen range', async () => {
    const store = useColourScalesStore()
    await add('rain_season')
    store.setRange(id('rain_season'), { min: 0, max: 50 })
    await add('rain_month')

    expect(store.scales[id('rain_month')].requestRange).toBe('0,50')
    await store.loadLegend(id('rain_month'))

    expect(shown('rain_month')).toEqual({
      unit: 'mm',
      top: 50,
      isOfRequest: true,
    })
  })

  it('shares the range between layers in the same unit only', async () => {
    const store = useColourScalesStore()
    await add('rain_season')
    await add('rain_month')
    await add('snow_depth')

    store.setRange(id('rain_season'), { min: 2, max: 8 })

    expect(store.scales[id('rain_month')].requestRange).toBe('2,8')
    expect(store.scales[id('snow_depth')].requestRange).toBeUndefined()

    store.resetRange(id('rain_month'))

    expect(store.scales[id('rain_season')].requestRange).toBeUndefined()
  })
})

describe('the legend of a range', () => {
  it('is asked once, and again when that is asked for', async () => {
    const store = useColourScalesStore()
    await add('rain_season')
    await store.loadLegend(id('rain_season'))
    store.setRange(id('rain_season'), { min: 0, max: 50 })
    await Promise.all([
      store.loadLegend(id('rain_season')),
      store.loadLegend(id('rain_season')),
    ])
    await store.loadLegend(id('rain_season'))
    await store.loadLegend(id('rain_season'), { again: true })
    store.resetRange(id('rain_season'))
    await store.loadLegend(id('rain_season'))

    expect(requests).toEqual([
      'rain_season',
      'rain_season 0,50',
      'rain_season 0,50',
      'rain_season',
    ])
    expect(shown('rain_season')).toMatchObject({ top: 25, isOfRequest: true })
  })

  it('is not of an earlier range that answers late', async () => {
    const store = useColourScalesStore()
    await add('rain_season')
    let answer!: () => void
    held.false = new Promise((resolve) => (answer = resolve))
    store.setRange(id('rain_season'), { min: 0, max: 50 })
    const first = store.loadLegend(id('rain_season'))
    held.false = undefined
    store.setRange(id('rain_season'), { min: 0, max: 80 })
    await store.loadLegend(id('rain_season'))
    answer()
    await first

    expect(shown('rain_season')).toMatchObject({ top: 80, isOfRequest: true })
  })

  it('says when it could not be loaded, and can be asked again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const store = useColourScalesStore()
    await add('rain_season')
    store.setRange(id('rain_season'), { min: 0, max: 50 })
    isFailing = true
    await store.loadLegend(id('rain_season'))

    expect(store.scales[id('rain_season')].hasLegendFailed).toBe(true)

    isFailing = false
    await store.loadLegend(id('rain_season'))

    expect(store.scales[id('rain_season')].hasLegendFailed).toBe(false)
    expect(shown('rain_season')).toMatchObject({ top: 50, isOfRequest: true })
  })

  it('says so too when the first legend of a layer could not be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const store = useColourScalesStore()
    isFailing = true
    await add('rain_season')
    expect(store.missingScales[id('rain_season')]).toBe('failed')

    isFailing = false
    const again = add('rain_season')
    expect(store.missingScales[id('rain_season')]).toBe('loading')
    await again
    expect(store.missingScales).toEqual({})
    expect(shown('rain_season').unit).toBe('mm')
  })

  it('is not of the units of before a switch', async () => {
    const store = useColourScalesStore()
    let answer!: () => void
    held.false = new Promise((resolve) => (answer = resolve))
    const first = add('rain_season', false)
    store.clearScales()
    await add('rain_season', true)
    answer()
    await first

    expect(shown('rain_season').unit).toBe('inch')
  })
})

// Two maps of different layers ask for their scales when the units change
describe.each(['instant', 'slow'])('a switch of units, %s answers', (speed) => {
  it('keeps the legend of each of two maps, there and back', async () => {
    const store = useColourScalesStore()
    const layers = ['rain_season', 'snow_depth']
    await Promise.all(layers.map((layerName) => add(layerName)))

    for (const useDisplayUnits of [true, false, true]) {
      let answer = () => {}
      if (speed === 'slow') {
        held[String(useDisplayUnits)] = new Promise(
          (resolve) => (answer = resolve),
        )
      }
      // Each map asks for its own layer, one after the other
      const first = add(layers[0], useDisplayUnits)
      const second = add(layers[1], useDisplayUnits)
      answer()
      await Promise.all([first, second])

      expect(Object.keys(store.scales)).toHaveLength(2)
      for (const layerName of layers) {
        expect(shown(layerName).unit).toBe(
          useDisplayUnits ? 'inch' : units[layerName],
        )
      }
    }
  })
})
