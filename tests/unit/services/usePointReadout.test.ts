// @vitest-environment jsdom
import { LngLatBounds } from 'maplibre-gl'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { createApp, nextTick, reactive, type App } from 'vue'
import type { LayerState } from '@/lib/map/pictureStatus'
import { i18n, loadLocale } from '@/plugins/i18n'
import { toMercator } from '@turf/projection'
import { usePointReadout, type Streamlines } from '@/services/usePointReadout'

vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'http://example.test/FewsWebServices' },
}))
vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn:
    ({ controller }: { controller: AbortController }) =>
    async (request: Request) =>
      new Request(request, { signal: controller.signal }),
}))

const at = (hour: number) => new Date(Date.UTC(2026, 11, 26, hour))
const times = Array.from({ length: 24 }, (_, hour) => at(hour))
const basin = new LngLatBounds([3, 50, 7, 53])
const far = new LngLatBounds([80, 10, 84, 14])

let requests: URL[]
let isFailing: boolean
let timeZone: string | undefined
let eventTime: string
let value: string
let timeStep: object | undefined
let app: App

beforeEach(async () => {
  vi.useFakeTimers()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  setActivePinia(createPinia())
  await loadLocale('en-GB')
  requests = []
  isFailing = false
  timeZone = undefined
  eventTime = '05:00:00'
  value = '1.5'
  timeStep = undefined
  vi.stubGlobal('fetch', async (input: Request | URL | string) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    requests.push(url)
    if (isFailing) return new Response('', { status: 500 })
    if (url.pathname.endsWith('/actions')) {
      const request =
        'rest/fewspiservice/v1/timeseries/grid?taskRunIds=run-1&x=1'
      return Response.json({
        results: [{ type: 'PI', requests: [{ request }] }],
      })
    }
    return Response.json({
      timeZone,
      timeSeries: [
        {
          header: { missVal: '-999', units: 'mm', timeStep },
          events: [{ date: '2026-12-26', time: eventTime, value }],
        },
      ],
    })
  })
})
afterEach(() => {
  app.unmount()
  vi.useRealTimers()
})

function setup() {
  const map = reactive({
    nodeId: 'reach',
    layerState: 'ready' as LayerState,
    isLayerShown: true,
    isReadable: true,
    hasNoData: false,
    layerBox: basin as LngLatBounds | undefined,
    picture: { name: 'rain', time: at(5) } as object | undefined,
    isBusy: false,
    scaleUnit: 'mm',
    streamlines: undefined as Streamlines | undefined,
    dataVersion: 'first',
    aggregationType: undefined as string | undefined,
    runStart: undefined as Date | undefined,
  })
  let result!: ReturnType<typeof usePointReadout>
  app = createApp({
    setup() {
      result = usePointReadout({
        nodeId: () => map.nodeId,
        layerState: () => map.layerState,
        isLayerShown: () => map.isLayerShown,
        isReadable: () => map.isReadable,
        hasNoData: () => map.hasNoData,
        layerBox: () => map.layerBox as LngLatBounds | undefined,
        picture: () => map.picture as never,
        info: () => ({
          times,
          hasElevation: false,
          dataVersion: map.dataVersion,
          aggregationType: map.aggregationType,
          runStart: map.runStart,
        }),
        isBusy: () => map.isBusy,
        member: () => undefined,
        scaleUnit: () => map.scaleUnit,
        streamlines: () => map.streamlines,
      })
      return () => null
    },
  })
  app.use(i18n).mount(document.createElement('div'))
  return { map, ...result }
}

/** All that is under way, with the delays */
async function settle() {
  await nextTick()
  await vi.advanceTimersByTimeAsync(500)
}

const place = { lng: 5, lat: 52 }

describe('usePointReadout', () => {
  it('reads the value, and marks it only in the unit of the scale', async () => {
    const { map, pick, text, mark } = setup()
    pick(place)
    await settle()
    expect(text.value?.main).toBe('1.5 mm')
    expect(mark.value).toBe(1.5)
    map.scaleUnit = 'inch'
    expect(mark.value).toBeUndefined()
  })

  it('asks nothing while the time is busy, and once after that', async () => {
    const { map, pick, text } = setup()
    map.isBusy = true
    pick(place)
    await settle()
    expect(text.value?.main).toBe('…')
    expect(text.value?.spoken).toBe('')
    expect(requests).toHaveLength(0)
    map.isBusy = false
    await settle()
    expect(text.value?.main).toBe('1.5 mm')
    map.isBusy = true
    await settle()
    map.isBusy = false
    await settle()
    expect(requests).toHaveLength(1)
  })

  it('asks FEWS which request a task run needs', async () => {
    const { map, pick, text } = setup()
    map.picture = { name: 'rain', time: at(5), taskRunId: 'run-1' }
    pick(place)
    await settle()
    expect(requests.map((url) => url.pathname.split('/v1/')[1])).toEqual([
      'timeseries/grid/actions',
      'timeseries/grid',
    ])
    expect(requests[0].searchParams.get('taskRunId')).toBe('run-1')
    expect(requests[0].searchParams.get('documentFormat')).toBe('PI_JSON')
    expect(requests[1].searchParams.get('taskRunIds')).toBe('run-1')
    expect(text.value?.main).toBe('1.5 mm')
  })

  it.each([
    ['1.0', '06:00:00'],
    ['-5.0', '00:00:00'],
  ])('reads a task run in the zone %s of its answer', async (zone, time) => {
    const { map, pick, text } = setup()
    timeZone = zone
    eventTime = time
    map.picture = { name: 'rain', time: at(5), taskRunId: 'run-1' }
    pick(place)
    await settle()
    expect(text.value?.main).toBe('1.5 mm')
  })

  it('reads again when the layer has newer data, not at each new picture', async () => {
    const { map, pick } = setup()
    pick(place)
    await settle()
    map.picture = { name: 'rain', time: at(5) }
    await settle()
    expect(requests).toHaveLength(1)
    map.dataVersion = 'second'
    await settle()
    expect(requests).toHaveLength(2)
  })

  it('keeps the value until that of newer data is there', async () => {
    const { map, pick, text, isPending } = setup()
    pick(place)
    await settle()
    const { spoken } = text.value!

    map.dataVersion = 'second'
    await nextTick()
    expect(text.value?.main).toBe('1.5 mm')
    expect(isPending.value).toBe(false)
    await settle()
    expect(text.value?.spoken).toBe(spoken)

    value = '2.5'
    map.dataVersion = 'third'
    await nextTick()
    expect(text.value?.main).toBe('1.5 mm')
    await settle()
    expect(text.value?.main).toBe('2.5 mm')
    expect(text.value?.spoken).toMatch(/^2.5 mm/)

    isFailing = true
    map.dataVersion = 'fourth'
    await settle()
    expect(text.value?.main).toBe('Value not loaded')

    // At another time nothing is kept
    isFailing = false
    map.picture = { name: 'rain', time: at(6) }
    await nextTick()
    expect(text.value?.main).toBe('Reading …')
  })

  it('tells only another value, also when the sum starts with a newer run', async () => {
    const { map, pick, text } = setup()
    timeStep = { unit: 'hour', multiplier: '1' }
    map.aggregationType = 'Accumulation'
    map.runStart = at(1)
    map.picture = {
      name: 'rain',
      time: at(5),
      aggregationLabel: 'to Display Time',
    }
    pick(place)
    await settle()
    expect(text.value?.details[1]).toBe('1 of 4 steps')
    const { spoken } = text.value!
    map.runStart = at(2)
    await nextTick()
    expect(text.value?.details[1]).toBe('1 of 4 steps')
    await settle()
    expect(text.value?.details[1]).toBe('1 of 3 steps')
    expect(text.value?.spoken).toBe(spoken)
  })

  it.each([
    ['24 hours', '1 day', 'Accumulation'],
    ['1 month', '1 year', 'Accumulation'],
    ['3 hours', '6 hours', 'Mean'],
  ])('reads on from %s to %s of a layer with %s', async (from, to, type) => {
    const { map, pick, text } = setup()
    map.aggregationType = type
    map.picture = { name: 'rain', time: at(5), aggregationLabel: from }
    pick(place)
    await settle()
    expect(text.value?.main).toBe('1.5 mm')
    map.picture = { name: 'rain', time: at(5), aggregationLabel: to }
    await settle()
    expect(text.value?.main).toBe('1.5 mm')
  })

  it('says a sum only where the answer has one', async () => {
    const { map, pick, text } = setup()
    map.aggregationType = 'Accumulation'
    map.picture = { name: 'rain', time: at(5), aggregationLabel: '3 hours' }
    pick(place)
    await nextTick()
    expect(text.value?.main).toBe('Reading …')
    expect(text.value?.details[0]).toMatch(/^at /)
    await settle()
    expect(text.value?.details[0]).toMatch(/^only the time step of /)

    value = '-999'
    map.dataVersion = 'second'
    await settle()
    expect(text.value?.main).toBe('No value here')
    expect(text.value?.details[0]).toMatch(/^at /)

    timeStep = { unit: 'hour', multiplier: '1' }
    map.dataVersion = 'third'
    await settle()
    expect(text.value?.main).toBe('No value here')
    expect(text.value?.details[0]).toMatch(/^3 h sum to /)
  })

  it('has no value, and asks nothing, without data', async () => {
    const { map, pick, text } = setup()
    map.hasNoData = true
    map.picture = undefined
    pick(place)
    await settle()
    expect(text.value?.main).toBe('No value here')
    expect(requests).toHaveLength(0)
  })

  it('stays at the next node only when the place is in its layer', async () => {
    const { map, pick, point } = setup()
    pick(place)
    await settle()
    for (const [nodeId, box, isKept] of [
      ['same place', basin, true],
      ['unknown place', undefined, true],
      ['elsewhere', far, false],
    ] as const) {
      map.nodeId = nodeId
      map.layerState = 'loading'
      await nextTick()
      expect(point.value).toBeDefined()
      map.layerBox = box
      map.layerState = 'ready'
      await nextTick()
      expect(!!point.value, nodeId).toBe(isKept)
    }
  })

  it('goes at a layer that cannot be read, not at one that failed', async () => {
    const { map, pick, point, text } = setup()
    pick(place)
    map.layerState = 'loading'
    await nextTick()
    expect(text.value?.main).toBe('…')
    map.isReadable = false
    map.layerState = 'failed'
    await nextTick()
    expect(text.value).toBeUndefined()
    expect(point.value).toBeDefined()

    map.layerState = 'loading'
    await nextTick()
    map.layerState = 'ready'
    await nextTick()
    expect(point.value).toBeUndefined()
  })

  it('is only out of sight while the layer is switched off', async () => {
    const { map, pick, text } = setup()
    pick(place)
    await settle()
    map.isLayerShown = false
    expect(text.value).toBeUndefined()
    map.isLayerShown = true
    expect(text.value?.main).toBe('1.5 mm')
  })

  it('goes back to the former point after a double click', () => {
    const { pick, formerPoint } = setup()
    pick(place)
    pick({ lng: 6, lat: 51 })
    expect(formerPoint.value).toEqual(place)
  })
})

describe('usePointReadout of streamlines', () => {
  /** One pixel of -1 to 1 m/s around the place */
  const lines = (more: Partial<Streamlines> = {}): Streamlines => ({
    velocities: {
      data: new Uint8Array([200, 200, 0]),
      width: 1,
      height: 1,
      uOffset: -1,
      vOffset: -1,
      uScale: 2,
      vScale: 2,
      area: [
        ...(toMercator([0, 40]) as [number, number]),
        ...(toMercator([10, 60]) as [number, number]),
      ],
      time: at(5),
    },
    isBusy: false,
    isLoading: false,
    hasFailed: false,
    isWaveCrest: false,
    isOtherScale: false,
    ...more,
  })

  async function readLines(streamlines = lines()) {
    const readout = setup()
    readout.map.scaleUnit = 'm/s'
    readout.map.streamlines = streamlines
    readout.pick(place)
    await settle()
    return readout
  }

  it('reads the picture at once, without a request', async () => {
    const { map, text, mark, isPending } = await readLines()
    expect(text.value?.main).toBe('0.80 m/s · towards 45° NE')
    expect(text.value?.details[0]).toMatch(/^at /)
    expect(mark.value).toBeCloseTo(0.804, 3)
    // Also while the time plays
    map.isBusy = true
    expect(isPending.value).toBe(false)
    expect(requests).toHaveLength(0)
  })

  it('shows nothing of another picture while one loads', async () => {
    const { map, text, mark } = await readLines()
    map.picture = undefined
    expect(text.value?.main).toBe('…')
    expect(mark.value).toBeUndefined()
  })

  it('has no value after a failure, or without velocities', async () => {
    const { map, text } = await readLines(
      lines({ velocities: undefined, hasFailed: true }),
    )
    expect(text.value?.main).toBe('Picture not loaded')
    map.streamlines = lines({ velocities: undefined })
    expect(text.value?.main).toBe('No value here')
  })

  it('has no unit and no mark on a scale with other labels', async () => {
    const { text, mark } = await readLines(lines({ isOtherScale: true }))
    expect(text.value?.main).toBe('0.80 · towards 45° NE')
    expect(mark.value).toBeUndefined()
  })

  it('gives only the direction of wave crests', async () => {
    const { text, mark } = await readLines(lines({ isWaveCrest: true }))
    expect(text.value?.main).toBe('towards 45° NE')
    expect(mark.value).toBeUndefined()
  })

  it('keeps the former value with its time while playing', async () => {
    const { map, text } = await readLines()
    const former = text.value!
    const shown = { name: 'rain', time: at(5) }
    const chosen = { name: 'rain', time: at(6) }
    map.picture = undefined
    map.streamlines = lines({ shown, chosen, isBusy: true })
    expect(text.value?.main).toBe(former.main)
    expect(text.value?.details).toEqual(former.details)

    // Not for another choice than of the time, nor when it stands still
    map.streamlines = lines({
      shown,
      chosen: { ...chosen, useDisplayUnits: true },
      isBusy: true,
    })
    expect(text.value?.main).toBe('…')
    map.streamlines = lines({ shown, chosen })
    expect(text.value?.main).toBe('…')
  })

  it('waits for the picture of a place that the last one does not have', async () => {
    const { map, pick, text } = await readLines()
    pick({ lng: 30, lat: 52 })
    expect(text.value?.main).toBe('Not in view')
    map.streamlines = lines({ isLoading: true })
    expect(text.value?.main).toBe('…')
    map.streamlines = lines({ hasFailed: true })
    expect(text.value?.main).toBe('Picture not loaded')
  })

  it('reads the layer in the way that it is drawn', async () => {
    const { map, text } = await readLines()
    map.streamlines = undefined
    await settle()
    expect(text.value?.main).toBe('1.5 m' + 'm')
    expect(requests).toHaveLength(1)
    map.streamlines = lines()
    await settle()
    expect(text.value?.main).toBe('0.80 m/s · towards 45° NE')
    expect(requests).toHaveLength(1)
  })
})
