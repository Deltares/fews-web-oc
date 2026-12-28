// @vitest-environment jsdom
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
  type MockInstance,
} from 'vite-plus/test'
import { createApp, h, nextTick, ref, shallowRef } from 'vue'
import { createPlot, type PlotConfig } from '@deltares/fews-web-oc-charts'
import { usePlot } from '@/lib/charts/v5/usePlot'

vi.mock('@deltares/fews-web-oc-charts', () => ({ createPlot: vi.fn() }))

function createFakePlot(container: HTMLElement) {
  const element = container.appendChild(document.createElement('div'))
  return {
    element,
    setConfig: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    destroy: vi.fn(() => element.remove()),
  }
}

async function mountUsePlot() {
  const title = ref('first')
  const failConfig = ref(false)
  const element = shallowRef<HTMLElement | null>(null)
  let result!: ReturnType<typeof usePlot>
  const host = document.createElement('div')
  createApp({
    setup() {
      result = usePlot(element, (): PlotConfig => {
        if (failConfig.value) throw new Error('bad config')
        return { title: title.value }
      })
      return () => h('div', { ref: element })
    },
  }).mount(host)
  await nextTick()
  return { ...result, title, failConfig, container: element.value! }
}

describe('usePlot', () => {
  const log = vi.spyOn(console, 'error')
  let clientWidth: MockInstance<() => number> | undefined

  beforeEach(() => {
    log.mockImplementation(() => {})
    vi.mocked(createPlot).mockImplementation(
      (container) =>
        createFakePlot(container) as unknown as ReturnType<typeof createPlot>,
    )
  })

  afterEach(() => {
    clientWidth?.mockRestore()
    clientWidth = undefined
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  test('returns an error from building the config and recovers', async () => {
    const { plot, error, failConfig, container } = await mountUsePlot()
    const failed = plot.value!

    failConfig.value = true
    await nextTick()
    expect(error.value).toEqual(new Error('bad config'))
    expect(plot.value).toBeUndefined()
    expect(failed.destroy).toHaveBeenCalled()

    failConfig.value = false
    await nextTick()
    expect(error.value).toBeUndefined()
    expect(container.childElementCount).toBe(1)
  })

  test('pauses a plot while its container has no size', async () => {
    const observers = new Set<{ callback: () => void }>()
    const resize = () => observers.forEach(({ callback }) => callback())
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(readonly callback: () => void) {}
        observe() {
          observers.add(this)
        }
        disconnect() {
          observers.delete(this)
        }
      },
    )
    clientWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get')

    // Created in a hidden container
    clientWidth.mockReturnValue(0)
    const { plot } = await mountUsePlot()
    expect(plot.value!.pause).toHaveBeenCalledTimes(1)
    expect(plot.value!.resume).not.toHaveBeenCalled()

    clientWidth.mockReturnValue(100)
    resize()
    expect(plot.value!.resume).toHaveBeenCalledTimes(1)

    clientWidth.mockReturnValue(0)
    resize()
    expect(plot.value!.pause).toHaveBeenCalledTimes(2)
  })

  test('destroys a plot that fails to update', async () => {
    const { plot, error, title } = await mountUsePlot()
    const failed = plot.value!
    vi.mocked(failed.setConfig).mockImplementation(() => {
      throw new Error('bad update')
    })

    title.value = 'second'
    await nextTick()

    expect(error.value).toEqual(new Error('bad update'))
    expect(failed.destroy).toHaveBeenCalled()
    expect(plot.value).toBeUndefined()
  })

  test('removes what a failed createPlot added and logs it once', async () => {
    vi.mocked(createPlot).mockImplementation((container) => {
      createFakePlot(container)
      throw new Error('bad plot')
    })
    const { error, title, container } = await mountUsePlot()

    title.value = 'second'
    await nextTick()

    expect(createPlot).toHaveBeenCalledTimes(2)
    expect(container.childElementCount).toBe(0)
    expect(error.value).toEqual(new Error('bad plot'))
    expect(log).toHaveBeenCalledTimes(1)
  })
})
