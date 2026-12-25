// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef, type Component } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AnimatedRasterLayer, {
  type AnimatedRasterLayerOptions,
} from '@/components/wms/AnimatedRasterLayer.vue'
import AnimatedStreamlineRasterLayer from '@/components/wms/AnimatedStreamlineRasterLayer.vue'

type Listener = (event?: unknown) => void

const fake = vi.hoisted(() => {
  const listeners = () => new Map<string, Set<(event?: unknown) => void>>()
  return {
    map: listeners(),
    visualiser: listeners(),
    isMoving: false,
    url: '',
    hasVelocities: true,
    update: undefined as (() => Promise<void>) | undefined,
    initialise: () => Promise.resolve(),
    transformRequest: undefined as ((request: Request) => unknown) | undefined,
  }
})

function add(target: Map<string, Set<Listener>>, name: string, on: Listener) {
  target.set(name, (target.get(name) ?? new Set()).add(on))
}
function fire(target: Map<string, Set<Listener>>, name: string, event = {}) {
  target.get(name)?.forEach((listener) => listener(event))
}

vi.mock('@/services/useMap', () => ({
  useMap: () => ({
    map: {
      on: (name: string, on: Listener) => add(fake.map, name, on),
      off: (name: string, on: Listener) => fake.map.get(name)?.delete(on),
      isMoving: () => fake.isMoving,
      getLayer: () => undefined,
      getSource: () => ({ url: fake.url }),
      getCanvas: () => ({ width: 100, height: 100 }),
      getBounds: () => ({
        getEast: () => 1,
        getWest: () => 0,
        getSouthWest: () => ({ toArray: () => [0, 0] }),
        getNorthEast: () => ({ toArray: () => [1, 1] }),
        getNorthWest: () => ({ toArray: () => [0, 1] }),
        getSouthEast: () => ({ toArray: () => [1, 0] }),
      }),
    },
  }),
}))
vi.mock('@/services/useLayer', () => ({
  useLayer: vi.fn(),
  useSource: vi.fn(() => ({})),
}))
vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => (request: Request) => request,
}))
vi.mock('@deltares/fews-wms-requests', () => ({
  WMSProvider: class {
    getMapUrl = ({ time }: { time: string }) => new URL(`http://test/?${time}`)
  },
}))
vi.mock('@deltares/webgl-streamline-visualizer', () => ({
  StreamlineStyle: {},
  TrailParticleShape: {},
  WMSStreamlineLayer: class {
    constructor(_id: string, options: { transformRequest: () => unknown }) {
      fake.transformRequest = options.transformRequest
      fake.update = () => this.updateVelocityField()
    }
    on = (name: string, on: Listener) => add(fake.visualiser, name, on)
    once = this.on
    boundingBoxWMS: number[] | null = null
    initialise = () => fake.initialise()
    setPaused = () => {}
    async updateVelocityField() {
      this.boundingBoxWMS = fake.hasVelocities ? [0, 0, 1, 1] : null
    }
    waitForInitialisation = () => Promise.resolve(false)
  },
}))

const at = (time: string): AnimatedRasterLayerOptions => ({
  name: 'currents',
  time: new Date(`2026-12-25T${time}:00.000Z`),
})
const urlAt = (time: string) => `http://test/?2026-12-25T${time}:00.000Z`

function mountLayer(component: Component, prop: 'layer' | 'layerOptions') {
  const layer = shallowRef(at('03:30'))
  const drawn = shallowRef<AnimatedRasterLayerOptions>()
  const failed = vi.fn()
  const app = createApp(() =>
    h(component, {
      [prop]: layer.value,
      layerId: 'layer',
      sourceId: 'source',
      onDrawn: (value?: AnimatedRasterLayerOptions) => (drawn.value = value),
      onFailed: failed,
    }),
  )
  app.mount(document.createElement('div'))
  return { app, layer, drawn, failed }
}

beforeEach(() => {
  vi.useFakeTimers()
  fake.isMoving = false
})
afterEach(() => {
  vi.useRealTimers()
  fake.map.clear()
  fake.visualiser.clear()
})

describe('AnimatedRasterLayer', () => {
  function newImage(url: string) {
    fake.url = url
    fire(fake.map, 'sourcedata', {
      sourceId: 'source',
      sourceDataType: 'metadata',
    })
  }

  it('says what the map draws once its image has arrived', async () => {
    const { app, layer, drawn } = mountLayer(AnimatedRasterLayer, 'layer')
    await vi.advanceTimersByTimeAsync(100)
    expect(drawn.value).toBeUndefined()
    newImage(urlAt('03:30'))
    expect(drawn.value).toBe(layer.value)

    // Another time is only drawn when its own image arrives
    layer.value = at('04:00')
    await vi.advanceTimersByTimeAsync(100)
    expect(drawn.value).toBeUndefined()
    fire(fake.map, 'error', { sourceId: 'source', error: new Error('abort') })
    fire(fake.map, 'sourcedata', { sourceId: 'source', isSourceLoaded: true })
    newImage(urlAt('03:30'))
    expect(drawn.value).toBeUndefined()
    newImage(urlAt('04:00'))
    expect(drawn.value).toBe(layer.value)
    app.unmount()
    expect(drawn.value).toBeUndefined()
  })

  it('says that its own image failed, not that of another source', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { app, failed } = mountLayer(AnimatedRasterLayer, 'layer')
    const error = new Error('500')
    fire(fake.map, 'error', { sourceId: 'overlay', error })
    fire(fake.map, 'error', { sourceId: 'source', error: new Error('abort') })
    expect(failed).not.toHaveBeenCalled()
    fire(fake.map, 'error', { sourceId: 'source', error })
    expect(failed).toHaveBeenCalledOnce()
    app.unmount()
  })

  it('waits for the image of the new area after the map moved', async () => {
    const { app, layer, drawn } = mountLayer(AnimatedRasterLayer, 'layer')
    await vi.advanceTimersByTimeAsync(100)
    newImage(urlAt('03:30'))

    fake.isMoving = true
    fire(fake.map, 'movestart')
    newImage(urlAt('03:30'))
    expect(drawn.value).toBeUndefined()
    fake.isMoving = false
    fire(fake.map, 'moveend')
    await vi.advanceTimersByTimeAsync(100)
    newImage(urlAt('03:30'))
    expect(drawn.value).toBe(layer.value)
    app.unmount()
  })
})

describe('AnimatedStreamlineRasterLayer', () => {
  function load(time: string) {
    fire(fake.visualiser, 'start-loading')
    fake.transformRequest?.(
      new Request(`http://test/?request=GetMap&time=2026-12-25T${time}:00Z`),
    )
    fake.transformRequest?.(
      new Request('http://test/?request=GetLegendGraphic'),
    )
  }

  it('says what the map draws once its velocities have arrived', async () => {
    const { app, layer, drawn } = mountLayer(
      AnimatedStreamlineRasterLayer,
      'layerOptions',
    )
    load('03:30')
    await nextTick()
    expect(drawn.value).toBeUndefined()
    fire(fake.visualiser, 'end-loading')
    expect(drawn.value).toBe(layer.value)
    app.unmount()
    expect(drawn.value).toBeUndefined()
  })

  it('says that the velocities failed, which the visualiser only logs', async () => {
    const { app, failed } = mountLayer(
      AnimatedStreamlineRasterLayer,
      'layerOptions',
    )
    await fake.update?.()
    expect(failed).not.toHaveBeenCalled()
    fake.hasVelocities = false
    await fake.update?.()
    expect(failed).toHaveBeenCalledOnce()
    app.unmount()
    fake.hasVelocities = true
  })

  it('says that the start failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fake.initialise = () => Promise.reject(new Error('500'))
    const { app, failed } = mountLayer(
      AnimatedStreamlineRasterLayer,
      'layerOptions',
    )
    fire(fake.visualiser, 'add')
    await vi.advanceTimersByTimeAsync(0)
    expect(failed).toHaveBeenCalledOnce()
    app.unmount()
  })

  it('does not count another time that the visualiser chose', () => {
    const { app, drawn } = mountLayer(
      AnimatedStreamlineRasterLayer,
      'layerOptions',
    )
    load('03:00')
    fire(fake.visualiser, 'end-loading')
    expect(drawn.value).toBeUndefined()
    app.unmount()
  })
})
