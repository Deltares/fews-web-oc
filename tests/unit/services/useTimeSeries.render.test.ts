// @vitest-environment jsdom
/** What is drawn between a change of the requests and their answer */
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  resetHostRefreshContext,
  resetHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { getChartState, type ChartStateResult } from '@/lib/charts/chartState'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import { useTimeSeries } from '@/services/useTimeSeries'

const config = { series: [{ dataResources: ['level'] }] } as ChartConfig
let held = false

async function flush() {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

beforeEach(() => {
  held = false
  provideHostWebserviceContext({
    getBaseUrl: () => 'https://example.test/fewswebservices',
    getAuthorizationHeaders: async () => new Headers(),
  })
  provideHostRefreshContext({ systemTick: ref(undefined) })
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      held
        ? new Promise<Response>(() => {})
        : Promise.resolve(
            new Response(JSON.stringify({ timeSeries: [] }), {
              headers: { 'Content-Type': 'application/json' },
            }),
          ),
    ),
  )
  // The signal of jsdom is not accepted by the request of Node
  const NodeRequest = globalThis.Request
  vi.stubGlobal(
    'Request',
    class extends NodeRequest {
      constructor(input: string, init?: RequestInit) {
        super(input, { ...init, signal: undefined })
      }
    },
  )
})

afterEach(() => {
  resetHostWebserviceContext()
  resetHostRefreshContext()
  vi.unstubAllGlobals()
})

test.each([
  ['period', 'noValues', true],
  ['location', 'loading', false],
] as const)(
  'no render after a change of %s answers for it',
  async (change, state, isPrevious) => {
    // Props, as the chart gets them from its owner
    const props = ref({ location: 'north', day: 1 })
    const renders: {
      day: number
      location: string
      result: ChartStateResult
    }[] = []
    const Chart = defineComponent({
      props: {
        location: { type: String, required: true },
        day: { type: Number, required: true },
      },
      setup(p) {
        const { series, loadStatus } = useTimeSeries(
          () => [
            { key: 'level', request: `timeseries?locationIds=${p.location}` },
          ],
          () => ({
            startTime: new Date(Date.UTC(2026, 4, p.day)),
            endTime: new Date(Date.UTC(2026, 4, p.day + 2)),
          }),
        )
        let previous: ChartStateResult | undefined
        return () => {
          previous = getChartState(config, series.value, loadStatus.value, {
            zoomed: false,
            previous,
          })
          renders.push({ day: p.day, location: p.location, result: previous })
          return h('div', previous.state)
        }
      },
    })
    const app = createApp({ render: () => h(Chart, props.value) })
    app.mount(document.createElement('div'))
    await flush()
    expect(renders.at(-1)?.result.state).toBe('noValues')

    held = true
    renders.length = 0
    props.value =
      change === 'period'
        ? { location: 'north', day: 3 }
        : { location: 'south', day: 1 }
    await nextTick()
    await flush()

    expect(renders.length).toBeGreaterThan(0)
    for (const { result } of renders) {
      expect(result.state).toBe(state)
      expect(!!result.isPrevious).toBe(isPrevious)
    }
    app.unmount()
  },
)
