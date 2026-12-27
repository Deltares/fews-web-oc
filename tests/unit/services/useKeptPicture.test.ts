import { createPinia, setActivePinia } from 'pinia'
import { effectScope, nextTick, ref, shallowRef, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Layer } from '@deltares/fews-wms-requests'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import { useKeptPicture } from '@/services/useKeptPicture'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<object>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

const at = (time: string) => new Date(`2026-12-26T${time}:00Z`)
const rain = (time: string, more = {}): AnimatedRasterLayerOptions => ({
  name: 'rain',
  time: at(time),
  useLastValue: true,
  elevation: 0,
  taskRunId: undefined,
  ensembleSelection: undefined,
  ...more,
})

let scope: EffectScope
beforeEach(() => {
  vi.useFakeTimers()
  setActivePinia(createPinia())
  scope = effectScope()
})
afterEach(() => {
  scope.stop()
  vi.useRealTimers()
})

function setup() {
  const state = {
    layerName: ref('rain'),
    capabilities: shallowRef<Layer>({ name: 'rain' } as Layer),
    times: shallowRef([at('01:00'), at('23:00')]),
    taskRunId: ref<string>(),
    requested: shallowRef<AnimatedRasterLayerOptions>(rain('17:00')),
    picture: shallowRef<AnimatedRasterLayerOptions | undefined>(rain('17:00')),
    isLayerShown: ref(true),
    isStreamline: ref(false),
    isTimeBusy: ref(false),
    isMapHidden: ref(false),
    elevationUnit: '',
  }
  const compare = scope.run(() => useKeptPicture(state))!
  /** As the layer of the kept picture does */
  function load(isSame = false) {
    compare.onDrawn()
    compare.onRequest(isSame)
  }
  async function keepAndMoveOn() {
    compare.keep()
    await nextTick()
    load()
    compare.onDrawn(compare.layer.value)
    state.requested.value = rain('18:00')
    await nextTick()
  }
  return {
    ...state,
    ...compare,
    /** What FEWS says of the chosen run, and of that of the kept picture */
    data: state.capabilities,
    keptData: compare.capabilities,
    load,
    keepAndMoveOn,
  }
}

describe('useKeptPicture', () => {
  it('keeps what is drawn, which can be shown once it is loaded', async () => {
    const map = setup()
    map.requested.value = rain('18:00')
    expect(map.canKeep.value).toBe(true)
    map.keep()
    await nextTick()
    expect(map.layer.value).toEqual(rain('17:00'))
    expect(map.status.value).toBe('loading')
    map.isWanted.value = true
    expect(map.isShown.value).toBe(false)
    map.load()
    map.onDrawn(map.layer.value)
    expect(map.status.value).toBe('ready')
    expect(map.isShown.value).toBe(true)
  })

  it.each([
    [
      'no picture',
      (map: ReturnType<typeof setup>) => (map.picture.value = undefined),
    ],
    [
      'streamlines',
      (map: ReturnType<typeof setup>) => (map.isStreamline.value = true),
    ],
    [
      'the layer off',
      (map: ReturnType<typeof setup>) => (map.isLayerShown.value = false),
    ],
    [
      'another layer',
      (map: ReturnType<typeof setup>) => (map.layerName.value = 'snow'),
    ],
  ])('keeps nothing with %s', (_, change) => {
    const map = setup()
    change(map)
    expect(map.canKeep.value).toBe(false)
    map.keep()
    expect(map.kept.value).toBeUndefined()
  })

  it('asks nothing for another time, and again for another period', async () => {
    const map = setup()
    await map.keepAndMoveOn()
    const { value: before } = map.layer
    map.requested.value = rain('19:00')
    await nextTick()
    expect(map.layer.value).toBe(before)
    expect(map.status.value).toBe('ready')

    map.isWanted.value = true
    map.requested.value = rain('19:00', { aggregationLabel: '6 hours' })
    await nextTick()
    expect(map.layer.value).toEqual(
      rain('17:00', { aggregationLabel: '6 hours' }),
    )
    // Not the picture of the former period
    expect(map.status.value).toBe('loading')
    expect(map.isShown.value).toBe(false)
    // The map does not go to B by itself
    map.onDrawn(map.layer.value)
    await nextTick()
    expect(map.status.value).toBe('ready')
    expect(map.isShown.value).toBe(false)
  })

  it('says that both are the same', async () => {
    const map = setup()
    await map.keepAndMoveOn()
    map.requested.value = rain('17:00')
    expect(map.status.value).toBe('same')
  })

  it('says that it failed, also after it was there', async () => {
    const map = setup()
    await map.keepAndMoveOn()
    map.load(true)
    expect(map.status.value).toBe('ready')
    map.onFailed()
    expect(map.status.value).toBe('failed')
    map.load(true)
    expect(map.status.value).toBe('loading')
  })

  it('asks again with newer data, not with another run', async () => {
    const map = setup()
    await map.keepAndMoveOn()
    const { value: before } = map.layer
    map.taskRunId.value = 'run'
    map.data.value = { name: 'rain', title: 'of run' } as Layer
    await nextTick()
    expect(map.layer.value).toBe(before)
    expect(map.keptData.value).toEqual({ name: 'rain' })
    expect(map.isOfSameRun.value).toBe(false)

    map.data.value = { name: 'rain' } as Layer
    await nextTick()
    expect(map.layer.value).not.toBe(before)
    expect(map.layer.value).toEqual(before)
  })

  it('is paused while the time plays, but not for the first picture', async () => {
    const map = setup()
    map.isTimeBusy.value = true
    map.keep()
    await nextTick()
    expect(map.isPaused.value).toBe(false)
    map.load()
    expect(map.isPaused.value).toBe(true)
    map.requested.value = rain('18:00')
    expect(map.status.value).toBe('waiting')
    map.isTimeBusy.value = false
    expect(map.status.value).toBe('loading')
    map.isMapHidden.value = true
    expect(map.isPaused.value).toBe(true)
  })

  it.each([
    [
      'otherLayer',
      (map: ReturnType<typeof setup>) => (map.layerName.value = 'snow'),
    ],
    [
      'streamlines',
      (map: ReturnType<typeof setup>) => (map.isStreamline.value = true),
    ],
    [
      'timeGone',
      (map: ReturnType<typeof setup>) => {
        map.times.value = [at('18:00'), at('23:00')]
        map.data.value = { name: 'rain' } as Layer
      },
    ],
    [
      'timeGone',
      (map: ReturnType<typeof setup>) =>
        (map.data.value = { completelyMissing: true } as Layer),
    ],
  ])('is gone for a reason that is told: %s', async (reason, change) => {
    const map = setup()
    await map.keepAndMoveOn()
    change(map)
    await nextTick()
    expect(map.kept.value).toBeUndefined()
    expect(map.layer.value).toBeUndefined()
    expect(map.note.value).toBe(`keptPicture.gone.${reason}`)
    vi.advanceTimersByTime(6000)
    expect(map.note.value).toBe('')
  })
})
