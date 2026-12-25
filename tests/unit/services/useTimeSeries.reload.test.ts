/** Loading other periods and other series, with the real composable */
import { computed, effectScope, ref, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  resetHostRefreshContext,
  resetHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { getChartState, type ChartStateResult } from '@/lib/charts/chartState'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import { useTimeSeries } from '@/services/useTimeSeries'

interface Pending {
  url: URL
  respond: (fails?: boolean) => void
}

let pending: Pending[]
let scope: EffectScope

async function flush() {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

async function respond({ fails = false, empty = false } = {}) {
  emptyResponses = empty
  const requests = pending
  pending = []
  for (const request of requests) request.respond(fails)
  await flush()
}

let emptyResponses = false

/** One value at the start of the period, named after the location */
function body(url: URL) {
  const [date, time] = url.searchParams.get('startTime')!.split('T')
  const startDate = { date, time: time.replace('Z', '') }
  return {
    timeSeries: [
      {
        header: {
          stationName: url.searchParams.get('locationIds'),
          parameterId: 'level',
          moduleInstanceId: 'module',
          missVal: '-999',
          startDate,
          endDate: startDate,
        },
        events: emptyResponses ? [] : [{ ...startDate, value: '1', flag: '0' }],
      },
    ],
  }
}

const day = (date: number) => new Date(Date.UTC(2026, 4, date))

const config = { series: [{ dataResources: ['level'] }] } as ChartConfig

function setup({ keys = ['level'], suffix = '' } = {}) {
  const urlSuffix = ref(suffix)
  const location = ref('north')
  const period = ref<[Date, Date]>([day(1), day(3)])
  const requestKeys = ref(keys)
  const enabled = ref(true)
  const requests = computed(() =>
    requestKeys.value.map((key) => ({
      key,
      request: `timeseries?locationIds=${location.value}${urlSuffix.value}`,
    })),
  )
  const options = computed(() => ({
    startTime: period.value[0],
    endTime: period.value[1],
  }))
  const { series, loading, loadStatus } = scope.run(() =>
    useTimeSeries(requests, options, enabled),
  )!

  let previous: ChartStateResult | undefined
  const state = () => {
    previous = getChartState(config, series.value, loadStatus.value, {
      zoomed: false,
      previous,
      period: period.value,
    })
    return previous.state
  }
  const shown = () => series.value.level?.header.location
  return {
    location,
    period,
    requestKeys,
    urlSuffix,
    enabled,
    series,
    loading,
    loadStatus,
    state,
    shown,
  }
}

describe('loading other periods and series', () => {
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
            const url = new URL(request.url)
            pending.push({
              url,
              respond: (fails) =>
                resolve(
                  new Response(JSON.stringify(body(url)), {
                    status: fails ? 500 : 200,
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

  test('the lines stay while another period loads and after it fails', async () => {
    const { period, loadStatus, state, shown } = setup()
    await flush()
    await respond()
    expect(state()).toBe('ok')

    // A zoom or a running period, which overlaps with what is loaded
    period.value = [day(1), day(2)]
    await flush()
    expect(loadStatus.value.pendingKeys).toEqual(['level'])
    expect(shown()).toBe('north')
    expect(state()).toBe('ok')

    await respond({ fails: true })
    expect(loadStatus.value.failedKeys).toEqual(['level'])
    expect(shown()).toBe('north')
    expect(state()).toBe('ok')
  })

  test('a period without the loaded values waits, then says it failed', async () => {
    const { period, state } = setup()
    await flush()
    await respond()
    expect(state()).toBe('ok')

    period.value = [day(10), day(12)]
    await flush()
    expect(state()).toBe('loading')
    await respond({ fails: true })
    expect(state()).toBe('failed')
  })

  test.each([
    ['no values', { empty: true }, 'noValues'],
    ['a failure', { fails: true }, 'failed'],
  ])(
    'a message of %s stays while the period moves',
    async (_, answer, message) => {
      const { period, state } = setup()
      await flush()
      await respond(answer)
      expect(state()).toBe(message)

      period.value = [day(2), day(4)]
      await flush()
      expect(state()).toBe(message)
      await respond(answer)
      expect(state()).toBe(message)
    },
  )

  test('never shows the values of another location', async () => {
    const { location, loadStatus, state, shown } = setup()
    await flush()
    await respond({ empty: true })
    expect(state()).toBe('noValues')

    location.value = 'south'
    expect(shown()).toBeUndefined()
    await flush()
    expect(shown()).toBeUndefined()
    expect(state()).toBe('loading')

    await respond({ fails: true })
    expect(shown()).toBeUndefined()
    expect(state()).toBe('failed')
  })

  test('nor when its response arrives just as the location changes', async () => {
    // The response can land at each step between the change and the moment
    // the earlier request is cancelled
    for (let steps = 0; steps < 60; steps++) {
      const { location, shown } = setup()
      await flush()
      const [request] = pending
      pending = []
      request.respond()
      for (let step = 0; step < steps; step++) await null
      location.value = 'south'
      await flush()
      expect(shown(), `after ${steps} steps`).not.toBe('north')
      pending = []
      scope.stop()
      scope = effectScope()
    }
  })

  test.each([
    ['load', { fails: false }, []],
    ['fail', { fails: true }, ['level', 'copy']],
  ])('keys with the same URL both %s', async (_, answer, failed) => {
    const { loadStatus, series } = setup({ keys: ['level', 'copy'] })
    await flush()
    // They share one request
    expect(pending).toHaveLength(1)
    await respond(answer)

    expect(loadStatus.value.pendingKeys).toEqual([])
    expect(loadStatus.value.failedKeys).toEqual(failed)
    expect(Object.keys(series.value)).toEqual(
      failed.length > 0 ? [] : ['level', 'copy'],
    )
  })

  test('is loading while there is nothing to show for the request', async () => {
    const { location, period, loading } = setup()
    await flush()
    expect(loading.value).toBe(true)
    await respond()
    expect(loading.value).toBe(false)

    // The lines of the same series stay, so this is only a refresh
    period.value = [day(2), day(4)]
    await flush()
    expect(loading.value).toBe(false)
    await respond()

    location.value = 'south'
    expect(loading.value).toBe(true)
    await flush()
    expect(loading.value).toBe(true)
    await respond({ fails: true })
    expect(loading.value).toBe(false)
  })

  test('a period in the URL that the query replaces changes nothing', async () => {
    const { loadStatus, urlSuffix } = setup({
      suffix: '&startTime=2020-01-01T00:00:00Z',
    })
    await flush()
    await respond()

    urlSuffix.value = '&startTime=2021-01-01T00:00:00Z'
    await flush()
    // The URL with the period of the query is the same, so nothing is asked
    expect(pending).toHaveLength(0)
    expect(loadStatus.value.pendingKeys).toEqual([])
  })

  test('forgets a response of a retry with its key', async () => {
    const { loadStatus, requestKeys, shown } = setup()
    await flush()
    await respond({ fails: true })
    loadStatus.value.retry(['level'])
    await flush()
    await respond()
    expect(shown()).toBe('north')

    requestKeys.value = []
    await flush()
    requestKeys.value = ['level']
    expect(shown()).toBeUndefined()
    expect(loadStatus.value.pendingKeys).toEqual(['level'])
  })

  test('forgets a failure with its key', async () => {
    const { loadStatus, requestKeys } = setup()
    await flush()
    await respond({ fails: true })
    expect(loadStatus.value.failedKeys).toEqual(['level'])

    requestKeys.value = []
    await flush()
    requestKeys.value = ['level']
    expect(loadStatus.value.failedKeys).toEqual([])
    expect(loadStatus.value.pendingKeys).toEqual(['level'])
  })

  test('does not take over the old location after being disabled', async () => {
    const { location, enabled, requestKeys, loadStatus, shown } = setup()
    await flush()
    await respond()

    // Disabled, the key leaves and returns for another location.
    enabled.value = false
    await flush()
    // Not to no keys at all, as that drops the entries
    requestKeys.value = ['other']
    await flush()
    location.value = 'south'
    requestKeys.value = ['level']
    await flush()
    enabled.value = true
    await flush()

    expect(shown()).toBeUndefined()
    expect(loadStatus.value.pendingKeys).toEqual(['level'])
    await respond()
    expect(shown()).toBe('south')
  })

  test.each([
    ['while it loads', false],
    ['after its answer', true],
  ])(
    'a key that leaves and returns at once %s does not stay pending',
    async (_, answered) => {
      const { requestKeys, loadStatus } = setup()
      await flush()
      if (answered) await respond()

      requestKeys.value = []
      requestKeys.value = ['level']
      await flush()
      await respond()

      expect(loadStatus.value.pendingKeys).toEqual([])
    },
  )

  test('takes an invalid date as no date', async () => {
    const { period } = setup()
    await flush()
    await respond()

    expect(() => (period.value = [new Date(Number.NaN), day(3)])).not.toThrow()
  })
})
