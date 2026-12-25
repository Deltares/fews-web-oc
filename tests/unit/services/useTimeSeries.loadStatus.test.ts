import { computed, effectScope, ref, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  resetHostRefreshContext,
  resetHostWebserviceContext,
  usePiTimeSeries,
  type PiTimeSeriesQueryOptions,
} from '@deltares/fews-web-oc-composables'
import { useLoadStatus } from '@/services/useTimeSeries/loadStatus'

interface Pending {
  url: string
  respond: (status?: number) => void
}

let pending: Pending[]
let scope: EffectScope

async function flush() {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

/** Answers the running requests, with an error for those of `failing` */
async function respond(failing: string[] = []) {
  const requests = pending
  pending = []
  for (const request of requests) {
    const fails = failing.some((name) => request.url.includes(`=${name}&`))
    request.respond(fails ? 500 : 200)
  }
  await flush()
}

const requestedNames = () =>
  pending.map(({ url }) => new URL(url).searchParams.get('filterId')).sort()

const day = (date: number) => new Date(Date.UTC(2026, 4, date))

function setup() {
  const query = ref<PiTimeSeriesQueryOptions>({
    startTime: day(1),
    endTime: day(2),
  })
  const requests = ['level', 'flow'].map((key) => ({
    key,
    relativeUrl: `timeseries?filterId=${key}`,
  }))

  return scope.run(() => {
    const piRequests = computed(() => requests)
    const main = usePiTimeSeries({ requests: piRequests, query })
    const { status, responses } = useLoadStatus(
      piRequests,
      query,
      ref(true),
      main,
    )
    return { query, main, status, responses }
  })!
}

describe('useLoadStatus', () => {
  beforeEach(() => {
    pending = []
    scope = effectScope()
    provideHostWebserviceContext({
      getBaseUrl: () => 'https://example.test/fewswebservices',
      getAuthorizationHeaders: async () => new Headers(),
    })
    provideHostRefreshContext({ systemTick: ref(undefined) })
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (request: Request) =>
          new Promise<Response>((resolve) => {
            pending.push({
              url: request.url,
              respond: (status = 200) =>
                resolve(
                  new Response(JSON.stringify({ timeSeries: [] }), {
                    status,
                    headers: { 'Content-Type': 'application/json' },
                  }),
                ),
            })
          }),
      ),
    )
  })

  afterEach(() => {
    scope.stop()
    resetHostWebserviceContext()
    resetHostRefreshContext()
    vi.unstubAllGlobals()
  })

  test('a response of another period is pending, or failed', async () => {
    const { query, status, responses } = setup()
    await flush()
    expect(status.value.pendingKeys).toEqual(['level', 'flow'])
    await respond()
    expect(status.value.pendingKeys).toEqual([])

    query.value = { startTime: day(3), endTime: day(4) }
    await flush()
    expect(status.value.pendingKeys).toEqual(['level', 'flow'])
    // The previous response stays visible while loading
    expect(Object.keys(responses.value)).toEqual(['level', 'flow'])

    await respond(['flow'])
    expect(status.value.pendingKeys).toEqual([])
    expect(status.value.failedKeys).toEqual(['flow'])
    expect(Object.keys(responses.value)).toEqual(['level'])
  })

  test('a failed refresh of the same period keeps the response', async () => {
    const { main, status, responses } = setup()
    await flush()
    await respond()

    void main.fetch()
    await flush()
    await respond(['flow'])

    expect(main.errors.value.flow).toBeDefined()
    expect(status.value.failedKeys).toEqual([])
    expect(status.value.pendingKeys).toEqual([])
    expect(Object.keys(responses.value)).toEqual(['level', 'flow'])
  })

  test('a failure stays while the same period is loaded again', async () => {
    const { main, status } = setup()
    await flush()
    await respond(['flow'])

    void main.fetch()
    await flush()

    expect(status.value.failedKeys).toEqual(['flow'])
    expect(status.value.retryingKeys).toEqual(['flow'])
  })

  test('trying again loads only what has not recovered', async () => {
    const { status, responses } = setup()
    await flush()
    await respond(['level', 'flow'])

    status.value.retry(['level'])
    await flush()
    expect(requestedNames()).toEqual(['level'])
    await respond()
    expect(status.value.failedKeys).toEqual(['flow'])

    status.value.retry(['flow'])
    await flush()
    expect(requestedNames()).toEqual(['flow'])
    await respond(['flow'])
    expect(status.value.failedKeys).toEqual(['flow'])
    expect(Object.keys(responses.value)).toEqual(['level'])

    status.value.retry(['flow'])
    await flush()
    expect(requestedNames()).toEqual(['flow'])
    await respond()
    expect(status.value.failedKeys).toEqual([])
  })
})
