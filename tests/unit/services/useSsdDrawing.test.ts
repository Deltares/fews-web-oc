import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { systemTimeAuthority } from '@/services/system-time'
import { useSsdDrawing } from '@/services/useSsdDrawing'

let scope: EffectScope
beforeEach(() => {
  vi.useFakeTimers()
  scope = effectScope()
})
afterEach(() => {
  scope.stop()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

async function setup({ isKnown = true } = {}) {
  const panelId = ref('panel')
  const wanted = ref(isKnown ? '1' : undefined)
  const isTimeBusy = ref(false)
  const isHidden = ref(false)
  const isLive = ref(true)
  const reload = vi.fn(() => Promise.resolve())
  const display = scope.run(() =>
    useSsdDrawing({ panelId, wanted, isTimeBusy, isHidden, isLive, reload }),
  )!
  const pass = async (ms: number) => {
    await nextTick()
    await vi.advanceTimersByTimeAsync(ms)
  }
  const want = async (src: string | undefined) => {
    wanted.value = src
    await pass(0)
  }
  await pass(0)
  return {
    ...display,
    panelId,
    isTimeBusy,
    isHidden,
    isLive,
    reload,
    pass,
    want,
  }
}

describe('what a schematic display asks for', () => {
  it('is only the last of what is wanted at the start', async () => {
    const { asked, want, isLoading } = await setup({ isKnown: false })
    expect(asked.value).toBeUndefined()
    expect(isLoading.value).toBe(true)
    await want('1')
    expect(asked.value).toBe('1')
  })

  it('goes on when a request is answered, while the time keeps changing', async () => {
    const { asked, want, pass, onLoad, drawn } = await setup()
    for (const src of ['2', '3', '4', '5', '6', '7', '8']) {
      await want(src)
      await pass(100)
    }
    expect(asked.value).toBe('1')
    onLoad('1')
    await pass(0)
    expect(drawn.value?.src).toBe('1')
    expect(asked.value).toBe('8')
  })

  it('replaces a slow request when the time stays', async () => {
    const { asked, want, pass } = await setup()
    await want('2')
    await pass(400)
    expect(asked.value).toBe('1')
    await pass(100)
    expect(asked.value).toBe('2')
  })

  it('waits for a slow request while playing, however long', async () => {
    const { asked, want, pass, isTimeBusy, onLoadError } = await setup()
    isTimeBusy.value = true
    await want('2')
    await pass(20_000)
    expect(asked.value).toBe('1')
    onLoadError('1')
    await pass(0)
    expect(asked.value).toBe('2')

    await want('3')
    await pass(20_000)
    expect(asked.value).toBe('2')
    isTimeBusy.value = false
    await pass(0)
    expect(asked.value).toBe('3')
  })

  it('leaves a fast server some time', async () => {
    const { asked, want, pass, onLoad } = await setup()
    onLoad('1')
    await want('2')
    expect(asked.value).toBe('1')
    await pass(250)
    expect(asked.value).toBe('2')
  })
})

describe('what is drawn', () => {
  it('is loading until it is there or has failed', async () => {
    const { want, pass, isLoading, onLoad, onLoadError, failed } = await setup()
    expect(isLoading.value).toBe(true)
    onLoad('1')
    expect(isLoading.value).toBe(false)
    await want('2')
    expect(isLoading.value).toBe(true)
    await pass(500)
    onLoadError('2')
    expect(isLoading.value).toBe(false)
    expect(failed.value).toBe('2')
    onLoad('2')
    expect(failed.value).toBeUndefined()
  })

  it('has nothing of the panel before it', async () => {
    const { panelId, want, pass, onLoad, drawn, asked } = await setup()
    onLoad('1')
    panelId.value = 'other'
    await nextTick()
    expect(asked.value).toBeUndefined()
    expect(drawn.value).toBeUndefined()
    await want('other 1')
    await pass(0)
    expect(asked.value).toBe('other 1')
    onLoad('1')
    expect(drawn.value).toBeUndefined()
  })
})

describe('a hidden display', () => {
  it('loads once when it can be seen again', async () => {
    const { asked, want, pass, onLoad, isHidden, isTimeBusy } = await setup()
    onLoad('1')
    isHidden.value = true
    isTimeBusy.value = true
    for (const src of ['2', '3', '4']) {
      await want(src)
      await pass(1000)
      expect(asked.value).toBe('1')
    }
    isHidden.value = false
    await pass(0)
    expect(asked.value).toBe('4')
  })
})

describe('a refresh', () => {
  const minute = 60_000

  it('is not for a drawing that is new or still loads', async () => {
    const { reload, refreshSoon, onLoad, pass } = await setup()
    await pass(30_000)
    refreshSoon()
    expect(reload).not.toHaveBeenCalled()
    onLoad('1')
    refreshSoon()
    refreshSoon()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('is each minute for a drawing of now, and every five for a fixed time', async () => {
    const { reload, refreshRegularly, onLoad, isLive, pass } = await setup()
    onLoad('1')
    const passMinutes = async (count: number) => {
      for (let index = 0; index < count; index++) {
        await pass(minute - 5000)
        refreshRegularly()
        await pass(5000)
      }
    }
    await passMinutes(3)
    expect(reload).toHaveBeenCalledTimes(3)
    isLive.value = false
    await passMinutes(4)
    expect(reload).toHaveBeenCalledTimes(3)
    await passMinutes(1)
    expect(reload).toHaveBeenCalledTimes(4)
    await passMinutes(5)
    expect(reload).toHaveBeenCalledTimes(5)
  })

  it('is not at the same moment for several displays', async () => {
    const displays = [await setup(), await setup(), await setup()]
    for (const { onLoad } of displays) onLoad('1')
    await displays[0].pass(minute)
    for (const { refreshRegularly } of displays) refreshRegularly()
    const isLoaded = () =>
      displays.filter(({ reload }) => reload.mock.calls.length > 0).length
    const counts = new Set<number>()
    for (let ms = 0; ms <= 5000; ms += 250) {
      await displays[0].pass(ms === 0 ? 0 : 250)
      counts.add(isLoaded())
    }
    expect(counts).toContain(1)
    expect(counts).toContain(2)
    expect(isLoaded()).toBe(3)
  })

  it('of a hidden drawing waits until it can be seen', async () => {
    const { reload, refreshRegularly, onLoad, isHidden, pass } = await setup()
    onLoad('1')
    isHidden.value = true
    await pass(minute)
    refreshRegularly()
    await pass(5000)
    expect(reload).not.toHaveBeenCalled()
    isHidden.value = false
    await nextTick()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('tells that the drawing is old, only as long as it takes', async () => {
    const { reload, refreshSoon, onLoad, isOld, pass } = await setup()
    onLoad('1')
    let answer = () => {}
    reload.mockImplementation(
      () => new Promise<void>((resolve) => (answer = resolve)),
    )
    // So long after the last one a regular refresh can come
    await pass(5.75 * minute)
    refreshSoon()
    expect(isOld.value).toBe(false)
    answer()
    await pass(60 * minute)
    expect(isOld.value).toBe(false)
    refreshSoon()
    expect(isOld.value).toBe(true)
    onLoad('1')
    answer()
    await pass(0)
    expect(isOld.value).toBe(false)
  })

  it.each([
    ['now', true, 60],
    ['a fixed time', false, 12],
  ])(
    'of %s goes on when the clock of FEWS stands still',
    async (_, isLiveTime, count) => {
      const stopped = new Date()
      vi.spyOn(systemTimeAuthority, 'now').mockImplementation(() => stopped)
      const display = await setup()
      const { reload, refreshRegularly, onLoad, pass } = display
      const { isLive, isHidden, isOld, drawn } = display
      isLive.value = isLiveTime
      onLoad('1')
      for (let index = 0; index < 60; index++) {
        await pass(minute - 5000)
        refreshRegularly()
        await pass(5000)
      }
      expect(reload).toHaveBeenCalledTimes(count)

      isHidden.value = true
      await pass(600 * minute)
      reload.mockImplementation(() => new Promise(() => {}))
      isHidden.value = false
      await nextTick()
      expect(reload).toHaveBeenCalledTimes(count + 1)
      expect(isOld.value).toBe(true)
      // The text says it on the clock of FEWS
      expect(drawn.value?.loadedAt).toEqual(stopped)
    },
  )
})
