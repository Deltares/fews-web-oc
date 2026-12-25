import { effectScope, nextTick, ref } from 'vue'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { useLoadStatus } from '@/services/useTimeSeries/loadStatus'

type Args = Parameters<typeof useLoadStatus>

const retried = vi.hoisted(() => ({
  options: undefined as unknown,
  entries: undefined as unknown,
  responses: undefined as unknown,
  fetch: undefined as unknown,
}))

vi.mock('@deltares/fews-web-oc-composables', async () => {
  const { ref, shallowRef } = await import('vue')
  return {
    usePiTimeSeries: (options: unknown) => {
      retried.options = options
      retried.entries = ref({})
      retried.responses = shallowRef({})
      retried.fetch = vi.fn()
      return {
        entries: retried.entries,
        responses: retried.responses,
        fetch: retried.fetch,
        loading: ref(false),
        error: ref(null),
      }
    },
  }
})

function setup() {
  const requests = [
    { key: 'level', relativeUrl: 'level' },
    { key: 'flow', relativeUrl: 'flow' },
  ]
  const entries = ref<Record<string, object>>({
    level: { response: {}, error: null, loading: false },
    flow: { error: new Error('500'), loading: false },
  })
  const responses = ref<Record<string, object>>({ level: {} })
  const main = { entries, responses, refreshing: ref(false) }
  const scope = effectScope()
  const result = scope.run(() =>
    useLoadStatus(
      ref(requests) as unknown as Args[0],
      {} as Args[1],
      true as Args[2],
      main as unknown as Args[3],
    ),
  )!
  return { requests, entries, responses, result, scope }
}

const retriedRequests = () =>
  (retried.options as { requests: { value: unknown[] } }).requests.value

describe('useLoadStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  test('reports the series that failed, until they load', async () => {
    const { requests, entries, result, scope } = setup()
    const status = () => result.status.value

    expect(status().failedKeys).toEqual(['flow'])
    expect(status().pendingKeys).toEqual([])

    entries.value = {
      ...entries.value,
      flow: { error: null, loading: true },
    }
    await nextTick()
    expect(status().failedKeys).toEqual(['flow'])
    expect(status().retryingKeys).toEqual(['flow'])

    status().retry(['flow'])
    expect(retriedRequests()).toEqual([requests[1]])
    expect(retried.fetch).not.toHaveBeenCalled()
    status().retry(['flow'])
    expect(retried.fetch).toHaveBeenCalledOnce()

    const loaded = retried.responses as { value: object }
    loaded.value = { flow: {} }
    await nextTick()
    expect(status().failedKeys).toEqual([])
    expect(Object.keys(result.responses.value).sort()).toEqual([
      'flow',
      'level',
    ])
    scope.stop()
  })

  test('drops the retry once the main load has the series', async () => {
    const { entries, responses, result, scope } = setup()
    result.status.value.retry(['flow'])
    expect(retriedRequests()).toHaveLength(1)

    entries.value = {
      level: { response: {}, error: null, loading: false },
      flow: { response: {}, error: null, loading: false },
    }
    responses.value = { level: {}, flow: {} }
    await nextTick()
    expect(retriedRequests()).toEqual([])
    scope.stop()
  })
})
