import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { useSsdDrawing } from '@/services/useSsdDrawing'

let scope: EffectScope
beforeEach(() => {
  vi.useFakeTimers()
  scope = effectScope()
})
afterEach(() => {
  scope.stop()
  vi.useRealTimers()
})

async function setup({ isKnown = true } = {}) {
  const panelId = ref('panel')
  const wanted = ref(isKnown ? '1' : undefined)
  const isTimeBusy = ref(false)
  const isHidden = ref(false)
  const reload = vi.fn(() => Promise.resolve())
  const display = scope.run(() =>
    useSsdDrawing({ panelId, wanted, isTimeBusy, isHidden, reload }),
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
  return { ...display, panelId, isTimeBusy, isHidden, reload, pass, want }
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

describe('a refresh', () => {
  it('is not for a drawing that is new or still loads', async () => {
    const { reload, refreshWhenNeeded, onLoad, pass } = await setup()
    onLoad('1')
    refreshWhenNeeded()
    expect(reload).not.toHaveBeenCalled()
    await pass(10_000)
    refreshWhenNeeded()
    refreshWhenNeeded()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does not take the place of a slow request', async () => {
    const { reload, refreshWhenNeeded, pass } = await setup()
    await pass(30_000)
    refreshWhenNeeded()
    expect(reload).not.toHaveBeenCalled()
  })

  it('of a hidden drawing waits until it can be seen', async () => {
    const { reload, refreshWhenNeeded, onLoad, isHidden, pass } = await setup()
    onLoad('1')
    isHidden.value = true
    await pass(10_000)
    refreshWhenNeeded()
    refreshWhenNeeded()
    expect(reload).not.toHaveBeenCalled()
    isHidden.value = false
    await nextTick()
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
