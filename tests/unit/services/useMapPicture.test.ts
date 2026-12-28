import { effectScope, nextTick, ref, shallowRef, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import type { Layer } from '@deltares/fews-wms-requests'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import type { LayerState } from '@/lib/map/pictureStatus'
import { useMapPicture } from '@/services/useMapPicture'

const at = (time: string) => new Date(`2026-12-26T${time}:00Z`)
const rain = (time: string): AnimatedRasterLayerOptions => ({
  name: 'rain',
  time: at(time),
})

let scope: EffectScope
beforeEach(() => {
  vi.useFakeTimers()
  scope = effectScope()
})
afterEach(() => {
  scope.stop()
  vi.useRealTimers()
})

function setup(isForReport = false) {
  const requested = shallowRef<AnimatedRasterLayerOptions>(rain('19:15'))
  const isLoading = ref(false)
  const isTimeBusy = ref(false)
  const layerState = ref<LayerState>('ready')
  const isLayerShown = ref(true)
  const map = scope.run(() =>
    useMapPicture({
      layerState,
      capabilities: { name: 'rain' } as Layer,
      times: [at('19:15'), at('20:30')],
      expectsLayer: true,
      isLayerShown,
      requested,
      isLoading,
      isTimeBusy,
      drawnAs: 'static',
      isForReport,
    }),
  )!
  /** As the layer does for each picture */
  function load(layer: AnimatedRasterLayerOptions, isSame = false) {
    requested.value = layer
    map.onDrawn()
    map.onRequest(isSame)
    isLoading.value = true
  }
  function end(isDrawn = true) {
    isLoading.value = false
    if (isDrawn) map.onDrawn(requested.value)
    else map.onFailed(requested.value)
  }
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
  return {
    ...map,
    requested,
    isTimeBusy,
    layerState,
    isLayerShown,
    load,
    end,
    wait,
  }
}

describe('useMapPicture', () => {
  it('says after a while that it loads, and dims the former picture', async () => {
    const map = setup()
    map.load(rain('19:15'))
    map.end()
    await nextTick()
    map.load(rain('20:30'))
    await map.wait(400)
    expect(map.status.value).toBeUndefined()
    expect(map.opacity.value).toBe(1)
    await map.wait(200)
    expect(map.status.value).toMatchObject({
      kind: 'loading',
      time: at('20:30'),
      shownTime: at('19:15'),
    })
    expect(map.opacity.value).toBeLessThan(1)

    map.end()
    await nextTick()
    expect(map.status.value).toBeUndefined()
    expect(map.opacity.value).toBe(1)
  })

  it('takes the former picture away after a failure', async () => {
    const map = setup()
    map.load(rain('19:15'))
    map.end()
    map.load(rain('20:30'))
    map.end(false)
    await nextTick()
    expect(map.status.value).toMatchObject({ kind: 'failed', isEarlier: false })
    expect(map.isHidden.value).toBe(true)
    expect(map.opacity.value).toBe(0)

    // The failure is said until something else is known
    map.load(rain('19:15'))
    await map.wait(400)
    expect(map.status.value?.kind).toBe('failed')
    await map.wait(200)
    expect(map.status.value?.kind).toBe('loading')
  })

  it.each([
    ['the next time', '19:45'],
    ['another area', '20:30'],
    ['a retry', '20:30'],
  ])(
    'does not bring the removed picture back while %s loads slowly',
    async (name, time) => {
      const map = setup()
      map.load(rain('19:15'))
      map.end()
      map.load(rain('20:30'))
      map.end(false)
      if (name === 'another area') map.onDrawn()
      map.load(rain(time))
      if (name === 'a retry') map.showNow()
      for (const ms of [0, 300, 700]) {
        await map.wait(ms)
        expect(map.opacity.value).toBe(0)
        expect(map.isHidden.value).toBe(true)
      }
      expect(map.status.value).toEqual({
        kind: 'loading',
        time: at(time),
        shownTime: undefined,
        isEarlier: false,
      })
      map.end()
      await nextTick()
      expect(map.opacity.value).toBe(1)
      expect(map.isHidden.value).toBe(false)
    },
  )

  it('names the time that is drawn when it is another one', async () => {
    const map = setup()
    map.load(rain('20:30'))
    map.onDrawn(map.requested.value, at('20:00'))
    await nextTick()
    expect(map.pictureTime.value).toEqual(at('20:00'))
    expect(map.status.value).toEqual({ kind: 'otherTime', time: at('20:00') })
    expect(map.opacity.value).toBe(1)
  })

  it('keeps the picture when only another area failed', async () => {
    const map = setup()
    map.load(rain('19:15'))
    map.end()
    map.load(rain('19:15'))
    map.end(false)
    await nextTick()
    expect(map.status.value).toMatchObject({ kind: 'failed', isEarlier: true })
    expect(map.opacity.value).toBe(0.4)
  })

  it('says nothing while it plays smoothly, and does when it does not', async () => {
    const map = setup()
    map.load(rain('20:30'))
    map.end()
    await nextTick()
    map.isTimeBusy.value = true
    for (const time of ['19:15', '20:30', '19:15']) {
      map.load(rain(time))
      await map.wait(900)
      expect(map.status.value).toBeUndefined()
      map.end()
      await map.wait(100)
    }
    map.load(rain('20:30'))
    await map.wait(2100)
    expect(map.status.value?.kind).toBe('loading')
  })

  it('does not wait as long once the user has chosen a time', async () => {
    const map = setup()
    map.isTimeBusy.value = true
    map.load(rain('20:30'))
    await map.wait(100)
    map.isTimeBusy.value = false
    await map.wait(600)
    expect(map.status.value?.kind).toBe('loading')
  })

  it('does not nag about a refresh, except when it was asked for', async () => {
    const map = setup()
    map.load(rain('19:15'))
    map.end()
    map.load(rain('19:15'), true)
    await map.wait(1000)
    expect(map.status.value).toBeUndefined()
    map.end(false)
    await nextTick()

    map.load(rain('19:15'))
    map.showNow()
    expect(map.status.value?.kind).toBe('loading')
  })

  it('forgets the picture of another layer', async () => {
    const map = setup()
    map.load(rain('19:15'))
    map.end(false)
    await nextTick()
    map.layerState.value = 'loading'
    await nextTick()
    expect(map.status.value).toBeUndefined()
    map.requested.value = { name: 'wind', time: at('19:15') }
    expect(map.hasFailed.value).toBe(false)
    expect(map.picture.value).toBeUndefined()
  })

  it('forgets the picture of a layer that is switched off', () => {
    const map = setup()
    map.load(rain('19:15'))
    map.end()
    map.isLayerShown.value = false
    expect(map.picture.value).toBeUndefined()
  })

  it('never shows in a report that it loads', async () => {
    const map = setup(true)
    map.load(rain('19:15'))
    map.end()
    map.load(rain('20:30'))
    await map.wait(1000)
    expect(map.status.value).toBeUndefined()
    expect(map.opacity.value).toBe(1)
    map.end(false)
    expect(map.opacity.value).toBe(0)
  })
})
