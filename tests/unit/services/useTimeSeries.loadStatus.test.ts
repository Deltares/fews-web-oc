import { computed, effectScope, ref, type EffectScope } from 'vue'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vite-plus/test'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  resetHostRefreshContext,
  resetHostWebserviceContext,
  type PiTimeSeriesQueryOptions,
} from '@deltares/fews-web-oc-composables'
import { getChartState } from '@/lib/charts/chartState'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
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
    const main = useLoadStatus(
      computed(() => requests),
      query,
      ref(true),
    )
    return { query, main, status: main.status, responses: main.responses }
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

  test('a failed refresh of the same period keeps the response', async () => {
    const { main, status, responses } = setup()
    await flush()
    await respond()

    void main.fetch()
    await flush()
    await respond(['flow'])

    expect(status.value.failedKeys).toEqual(['flow'])
    expect(status.value.pendingKeys).toEqual([])
    expect(Object.keys(responses.value)).toEqual(['level', 'flow'])
  })

  test('a failure stays while the same period is loaded again', async () => {
    const { main, status } = setup()
    const config = { series: [{ dataResources: ['flow'] }] } as ChartConfig
    await flush()
    await respond(['flow'])
    const failed = getChartState(config, {}, status.value, {})
    expect(failed.state).toBe('failed')

    void main.fetch()
    await flush()

    expect(
      getChartState(config, {}, status.value, {
        previous: failed,
      }),
    ).toMatchObject({ state: 'failed', failedKeys: ['flow'] })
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

  test.each([
    ['with values', true, 'ok'],
    ['without values', false, 'failed'],
  ])(
    'a failure after a successful retry counts again, %s',
    async (_, hasValues, state) => {
      const { main, status, responses } = setup()
      const config = { series: [{ dataResources: ['level'] }] } as ChartConfig
      const values = hasValues
        ? ({
            level: { data: [{ x: day(1), y: 1, flag: '0' }] },
          } as unknown as Record<string, Series>)
        : {}
      await flush()
      await respond(['level'])
      status.value.retry(['level'])
      await flush()
      await respond()
      expect(status.value.failedKeys).toEqual([])

      for (let tick = 0; tick < 3; tick++) {
        void main.fetch()
        await flush()
        await respond(['level'])
      }

      expect(status.value.failedKeys).toEqual(['level'])
      // The lines of the retry stay
      expect(Object.keys(responses.value)).toContain('level')
      expect(getChartState(config, values, status.value, {}).state).toBe(state)

      // Trying again recovers once more
      status.value.retry(['level'])
      await flush()
      await respond()
      expect(status.value.failedKeys).toEqual([])
    },
  )

  test('a failure from before the successful retry stays recovered', async () => {
    const { main, status } = setup()
    await flush()
    await respond(['level'])
    status.value.retry(['level'])
    await flush()
    const [retry] = pending
    pending = []
    // The main instance fails once more while the retry is still loading
    void main.fetch()
    await flush()
    await respond(['level'])
    retry.respond(200)
    await flush()

    expect(status.value.failedKeys).toEqual([])
  })
})
