// @vitest-environment jsdom
import { createApp, h, shallowRef, watch, type Component } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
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
    /** What the visualiser asks for */
    time: '03:30',
    requests: [] as { time: string; answer: () => void }[],
    layer: undefined as
      | { boundingBoxWMS: number[] | null; abortController: AbortController }
      | undefined,
    start: vi.fn(),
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
      fake.layer = this
    }
    on = (name: string, on: Listener) => add(fake.visualiser, name, on)
    once = this.on
    boundingBoxWMS: number[] | null = null
    abortController = new AbortController()
    visualiser = { start: fake.start }
    initialise = () => fake.initialise()
    setPaused = () => {}
    async updateVelocityField() {
      // As the visualiser, which asks again after the move
      if (fake.isMoving) return
      fire(fake.visualiser, 'start-loading')
      const { time } = fake
      fake.transformRequest?.(
        new Request(`http://test/?request=GetMap&time=2026-12-25T${time}:00Z`),
      )
      const { signal } = this.abortController
      await new Promise<void>((answer) => {
        fake.requests.push({ time, answer })
        signal.addEventListener('abort', () => answer())
      })
      const isLoaded = fake.hasVelocities && !signal.aborted
      this.boundingBoxWMS = isLoaded ? [0, 0, 1, 1] : null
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
  const drawnTime = shallowRef<Date>()
  const failed = vi.fn()
  const app = createApp(() =>
    h(component, {
      [prop]: layer.value,
      layerId: 'layer',
      sourceId: 'source',
      onDrawn: (value?: AnimatedRasterLayerOptions, time?: Date) => {
        drawn.value = value
        drawnTime.value = time
      },
      onFailed: failed,
    }),
  )
  app.mount(document.createElement('div'))
  return { app, layer, drawn, drawnTime, failed }
}

beforeEach(() => {
  vi.useFakeTimers()
  fake.isMoving = false
  fake.hasVelocities = true
  fake.time = '03:30'
  fake.requests.length = 0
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
    await vi.advanceTimersByTimeAsync(100)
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

describe('a request for a picture', () => {
  it('says whether it is the one on the map, except when asked again', async () => {
    const layer = shallowRef(at('03:30'))
    const request = vi.fn()
    const component = shallowRef<InstanceType<typeof AnimatedRasterLayer>>()
    const app = createApp(() =>
      h(AnimatedRasterLayer, {
        ref: component,
        layer: layer.value,
        layerId: 'layer',
        sourceId: 'source',
        onRequest: request,
      }),
    )
    app.mount(document.createElement('div'))
    await vi.advanceTimersByTimeAsync(100)
    expect(request).toHaveBeenLastCalledWith(false)
    fake.url = urlAt('03:30')
    fire(fake.map, 'sourcedata', {
      sourceId: 'source',
      sourceDataType: 'metadata',
    })

    layer.value = at('03:30')
    await vi.advanceTimersByTimeAsync(100)
    expect(request).toHaveBeenLastCalledWith(true)
    component.value?.retry()
    expect(request).toHaveBeenLastCalledWith(false)
    expect(request).toHaveBeenCalledTimes(3)
    app.unmount()
  })
})

describe('AnimatedStreamlineRasterLayer', () => {
  const wait = () => vi.advanceTimersByTimeAsync(0)

  it('says what the map draws once its velocities have arrived', async () => {
    const { app, layer, drawn } = mountLayer(
      AnimatedStreamlineRasterLayer,
      'layerOptions',
    )
    void fake.update?.()
    await wait()
    expect(drawn.value).toBeUndefined()
    fake.requests[0].answer()
    await wait()
    expect(drawn.value).toBe(layer.value)
    app.unmount()
    expect(drawn.value).toBeUndefined()
  })

  it('says that the velocities failed, which the visualiser only logs', async () => {
    const { app, layer, failed } = mountLayer(
      AnimatedStreamlineRasterLayer,
      'layerOptions',
    )
    fake.hasVelocities = false
    void fake.update?.()
    await wait()
    expect(failed).not.toHaveBeenCalled()
    fake.requests[0].answer()
    await wait()
    expect(failed).toHaveBeenCalledExactlyOnceWith(layer.value)
    app.unmount()
  })

  it('asks for a later time after the earlier one has been answered', async () => {
    const { app, layer, drawn } = mountLayer(
      AnimatedStreamlineRasterLayer,
      'layerOptions',
    )
    void fake.update?.()
    await wait()
    for (const time of ['04:00', '04:30']) {
      layer.value = at(time)
      fake.time = time
      void fake.update?.()
      await wait()
    }
    expect(fake.requests).toHaveLength(1)

    fake.requests[0].answer()
    await wait()
    expect(drawn.value).toBeUndefined()
    expect(fake.requests.map(({ time }) => time)).toEqual(['03:30', '04:30'])
    fake.requests[1].answer()
    await wait()
    expect(drawn.value).toBe(layer.value)
    app.unmount()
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

  it('takes the nearest time as drawn, and says which one it is', async () => {
    const { app, layer, drawn, drawnTime, failed } = mountLayer(
      AnimatedStreamlineRasterLayer,
      'layerOptions',
    )
    fake.time = '03:00'
    void fake.update?.()
    await wait()
    fake.requests[0].answer()
    await wait()
    expect(drawn.value).toBe(layer.value)
    expect(drawnTime.value).toEqual(at('03:00').time)
    expect(failed).not.toHaveBeenCalled()
    app.unmount()
  })

  it('gives a slow request up for a newer one, and keeps the lines', async () => {
    const { app, layer, drawn, failed } = mountLayer(
      AnimatedStreamlineRasterLayer,
      'layerOptions',
    )
    void fake.update?.()
    await wait()
    fake.requests[0].answer()
    await wait()
    for (const time of ['04:00', '04:30']) {
      layer.value = at(time)
      fake.time = time
      void fake.update?.()
      await wait()
    }
    // The answer to 04:00 never comes
    expect(fake.requests).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(2100)
    expect(fake.requests.map(({ time }) => time)).toEqual([
      '03:30',
      '04:00',
      '04:30',
    ])
    expect(fake.layer?.boundingBoxWMS).not.toBeNull()
    expect(fake.start).toHaveBeenCalled()
    fake.requests[2].answer()
    await wait()
    expect(drawn.value).toBe(layer.value)
    expect(failed).not.toHaveBeenCalled()
    app.unmount()
  })

  it('asks nothing more for a layer that was removed', async () => {
    const { app } = mountLayer(AnimatedStreamlineRasterLayer, 'layerOptions')
    void fake.update?.()
    await wait()
    void fake.update?.()
    app.unmount()
    fake.layer?.abortController.abort()
    await vi.advanceTimersByTimeAsync(5000)
    expect(fake.requests).toHaveLength(1)
  })

  it('draws some of the times when a slow server cannot keep up', async () => {
    const { app, layer, drawnTime } = mountLayer(
      AnimatedStreamlineRasterLayer,
      'layerOptions',
    )
    const times = new Set<number>()
    let answered = 0
    // Another time each second, and an answer after three
    for (let tick = 0; tick < 120; tick++) {
      if (tick % 10 === 0) {
        fake.time = `04:${10 + tick / 10}`
        layer.value = at(fake.time)
        void fake.update?.()
      }
      await vi.advanceTimersByTimeAsync(100)
      for (const request of fake.requests.slice(answered)) {
        setTimeout(request.answer, 3000)
        answered++
      }
      if (drawnTime.value) times.add(drawnTime.value.getTime())
    }
    expect(times.size).toBeGreaterThanOrEqual(2)
    app.unmount()
  })

  it('says which earlier choice is drawn while a newer one loads', async () => {
    const { app, layer, drawn } = mountLayer(
      AnimatedStreamlineRasterLayer,
      'layerOptions',
    )
    const earlier = layer.value
    const seen: unknown[] = []
    watch(drawn, (value) => seen.push(value), { flush: 'sync' })
    void fake.update?.()
    await wait()
    layer.value = at('04:00')
    fake.time = '04:00'
    void fake.update?.()
    await wait()
    fake.requests[0].answer()
    await wait()
    expect(seen).toEqual([earlier, undefined])
    app.unmount()
  })

  it('says that it failed when no answer comes at all', async () => {
    const { app, layer, failed } = mountLayer(
      AnimatedStreamlineRasterLayer,
      'layerOptions',
    )
    void fake.update?.()
    await vi.advanceTimersByTimeAsync(59_000)
    expect(failed).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1100)
    expect(failed).toHaveBeenCalledExactlyOnceWith(layer.value)
    app.unmount()
  })

  it('says that it failed when the velocities stay of another choice', async () => {
    const { app, layer, drawn, failed } = mountLayer(
      AnimatedStreamlineRasterLayer,
      'layerOptions',
    )
    // The request has no display units, and no next one comes
    layer.value = { ...at('03:30'), useDisplayUnits: false }
    void fake.update?.()
    await wait()
    fake.requests[0].answer()
    await vi.advanceTimersByTimeAsync(200)
    expect(failed).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(100)
    expect(failed).toHaveBeenCalledExactlyOnceWith(layer.value)
    expect(drawn.value).toBeUndefined()
    app.unmount()
  })

  it('does not fail while a move holds the next request back', async () => {
    const { app, layer, failed } = mountLayer(
      AnimatedStreamlineRasterLayer,
      'layerOptions',
    )
    void fake.update?.()
    await wait()
    fake.requests[0].answer()
    await vi.advanceTimersByTimeAsync(100)
    // Another choice during a short move, which ends before the next request
    fake.isMoving = true
    layer.value = { ...layer.value, useDisplayUnits: false }
    void fake.update?.()
    await vi.advanceTimersByTimeAsync(20)
    fake.isMoving = false
    await vi.advanceTimersByTimeAsync(1000)
    expect(failed).not.toHaveBeenCalled()
    app.unmount()
  })
})
