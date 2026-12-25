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

function setup() {
  const location = ref('north')
  const period = ref<[Date, Date]>([day(1), day(3)])
  const requests = computed(() => [
    {
      key: 'level',
      request: `timeseries?locationIds=${location.value}`,
    },
  ])
  const options = computed(() => ({
    startTime: period.value[0],
    endTime: period.value[1],
  }))
  const { series, loadStatus } = scope.run(() =>
    useTimeSeries(requests, options),
  )!

  let previous: ChartStateResult | undefined
  const state = () => {
    previous = getChartState(config, series.value, loadStatus.value, {
      zoomed: false,
      previous: previous?.state,
      period: period.value,
    })
    return previous.state
  }
  const shown = () => series.value.level?.header.location
  return { location, period, series, loadStatus, state, shown }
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
    expect(loadStatus.value.reloadingKeys).toEqual([])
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
})
