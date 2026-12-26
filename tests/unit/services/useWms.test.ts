// @vitest-environment jsdom
import { createApp, nextTick, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useWmsLayerCapabilities, useWmsLegend } from '@/services/useWms'

interface Request {
  name: string
  answer: (response: unknown) => void
  fail: (error: Error) => void
}
const requests = vi.hoisted(() => [] as Request[])

vi.mock('@deltares/fews-wms-requests', () => {
  const request = (name: string) =>
    new Promise((answer, fail) => requests.push({ name, answer, fail }))
  return {
    WMSProvider: class {
      getCapabilities = ({ layers }: { layers: string }) => request(layers)
      getLegendGraphic = (filter: { colorscalerange?: string }) =>
        request(filter.colorscalerange ?? 'default')
    },
  }
})
vi.mock('@/services/useRefreshCoordinator', () => ({
  useRefreshCoordinator: vi.fn(),
}))
vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: vi.fn(),
}))

function withSetup<T>(setup: () => T) {
  let result!: T
  const app = createApp({
    setup() {
      result = setup()
      return () => null
    },
  })
  app.mount(document.createElement('div'))
  return { result, app }
}

const flush = () => new Promise((resolve) => setTimeout(resolve))
const layer = (name: string) => ({ layers: [{ name, title: name }] })

afterEach(() => {
  requests.length = 0
})

describe('useWmsLayerCapabilities', () => {
  it('ignores an answer that is overtaken by a later request', async () => {
    const layerName = ref('waves')
    const { result, app } = withSetup(() =>
      useWmsLayerCapabilities('http://test', layerName, undefined),
    )
    layerName.value = 'currents'
    await nextTick()
    layerName.value = 'waves'
    await nextTick()
    const [, currents, waves] = requests

    waves.answer(layer('waves'))
    await flush()
    expect(result.loading.value).toBe(false)
    currents.answer(layer('currents'))
    await flush()
    expect(result.layerCapabilities.value?.name).toBe('waves')
    app.unmount()
  })
})

describe('the state of the layer', () => {
  it('fails with the former layer at a refresh, not for another layer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const layerName = ref('waves')
    const { result, app } = withSetup(() =>
      useWmsLayerCapabilities('http://test', layerName, undefined),
    )
    expect(result.state.value).toBe('loading')
    requests[0].answer(layer('waves'))
    await flush()
    expect(result.state.value).toBe('ready')

    void result.refresh()
    expect(result.state.value).toBe('ready')
    requests[1].fail(new Error('500'))
    await flush()
    expect(result.state.value).toBe('failed')
    expect(result.loading.value).toBe(false)
    expect(result.layerCapabilities.value?.name).toBe('waves')

    layerName.value = 'currents'
    await nextTick()
    expect(result.state.value).toBe('loading')
    requests[2].fail(new Error('500'))
    await flush()
    expect(result.state.value).toBe('failed')
    expect(result.layerCapabilities.value).toBeUndefined()
    expect(result.times.value).toBeUndefined()

    // Only who asks for it tries again
    expect(requests).toHaveLength(3)
    void result.refresh()
    requests[3].answer(layer('currents'))
    await flush()
    expect(result.state.value).toBe('ready')
    app.unmount()
    vi.restoreAllMocks()
  })
})

describe('useWmsLegend', () => {
  it('ignores the legend of an earlier range', async () => {
    const range = ref('0,1')
    const style = { name: 'speed', title: 'Speed' }
    const { result, app } = withSetup(() =>
      useWmsLegend('http://test', 'currents', true, range, style, [style]),
    )
    range.value = '0,5'
    await nextTick()
    range.value = '0,9'
    await nextTick()
    const [first, second] = requests
    second.answer({ title: '0,9' })
    await flush()
    first.answer({ title: '0,5' })
    await flush()
    expect(result.value?.title).toBe('0,9')
    app.unmount()
  })
})
