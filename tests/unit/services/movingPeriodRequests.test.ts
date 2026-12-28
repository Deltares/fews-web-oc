// @vitest-environment jsdom
/** What a moving period asks FEWS, with the real store and composables */
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, toRef, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  resetHostRefreshContext,
  resetHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { useChartZoom } from '@/services/useFetchDomain'
import { usePaginatedTimeSeries, useTimeSeries } from '@/services/useTimeSeries'
import { useSystemTimeStore } from '@/stores/systemTime'

vi.mock('@/services/system-time', () => ({
  systemTimeAuthority: {
    now: () => new Date(),
    hasAnchor: () => true,
    syncFromBackend: async () => ({
      systemTime: new Date(),
      fetchedAtClientMs: Date.now(),
    }),
  },
}))

const MINUTE = 60_000
const now = Date.parse('2026-10-29T12:00:00Z')
const week = { start: { days: -7 }, end: { hours: 0 } }
const twoHours = { start: { hours: -2 }, end: { hours: 0 } }
const year = { start: { years: -1 }, end: { hours: 0 } }

let scope: EffectScope
/** The requests that were sent; one that was cancelled before is not */
let sent: URL[]
let answerDelay: number

const toFews = (date: Date) => {
  const [day, time] = date.toISOString().split('T')
  return { date: day, time: time.slice(0, 8) }
}

/** A value each minute until now, with the extra rows that are asked */
function answer(url: URL) {
  const get = (name: string) => url.searchParams.get(name)
  const extra = Number(get('beforeStartTimeCount') ?? 0) * MINUTE
  const start = Date.parse(get('startTime') ?? '2026-10-29T10:00:00Z') - extra
  const end = Date.parse(get('endTime') ?? '2026-10-30T00:00:00Z')
  const events = []
  const last = Math.min(end, Date.now())
  // Of a long period only the end, which is all that is looked at
  const first = Math.max(Math.ceil(start / MINUTE) * MINUTE, now - 600 * MINUTE)
  for (let time = first; time <= last; time += MINUTE) {
    events.push({ ...toFews(new Date(time)), value: '1', flag: '0' })
  }
  const header = {
    stationName: 'North',
    parameterId: 'level',
    moduleInstanceId: 'module',
    missVal: '-999',
    startDate: toFews(new Date(start)),
    endDate: toFews(new Date(end)),
  }
  return { timeSeries: [{ header, events }] }
}

beforeEach(() => {
  vi.useFakeTimers({ now })
  setActivePinia(createPinia())
  scope = effectScope()
  sent = []
  answerDelay = 200
  provideHostWebserviceContext({
    getBaseUrl: () => 'https://example.test/fews',
    getAuthorizationHeaders: async () => new Headers(),
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (request: Request) =>
        new Promise<Response>((resolve, reject) => {
          const { signal } = request
          if (signal.aborted) return reject(signal.reason)
          const url = new URL(request.url)
          sent.push(url)
          signal.addEventListener('abort', () => reject(signal.reason))
          setTimeout(
            () => resolve(new Response(JSON.stringify(answer(url)))),
            answerDelay,
          )
        }),
    ),
  )
})

afterEach(() => {
  scope.stop()
  resetHostRefreshContext()
  resetHostWebserviceContext()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const minutes = (count: number) => vi.advanceTimersByTimeAsync(count * MINUTE)

async function setup(
  interval: Parameters<
    ReturnType<typeof useSystemTimeStore>['selectPeriod']
  >[0]['interval'],
  { policies }: { policies?: [] } = {},
) {
  const store = useSystemTimeStore()
  provideHostRefreshContext({ systemTick: toRef(store, 'lastSyncAttemptAt') })
  await vi.advanceTimersByTimeAsync(1000)
  store.selectPeriod({ interval })
  const query = () => ({
    ...store.requestWindow,
    shownPeriod: { startTime: store.startTime, endTime: store.endTime },
    periodKey: `${store.periodSelectionCount}`,
  })
  const requests = [1, 2, 3, 4].map((id) => ({
    key: `${id}`,
    request: `timeseries?id=${id}`,
  }))
  const chart = () =>
    scope.run(() =>
      useTimeSeries(
        requests,
        query,
        undefined,
        undefined,
        policies && { policies },
      ),
    )!
  const table = () =>
    scope.run(() => usePaginatedTimeSeries(requests.slice(0, 1), query))!
  return { store, chart, table }
}

/** The number of requests in some minutes, after the first ones */
async function count(during: number) {
  await vi.advanceTimersByTimeAsync(2000)
  sent = []
  await minutes(during)
  return sent.length
}

const periods = () =>
  new Set(sent.map((url) => url.searchParams.get('endTime'))).size

describe('requests of a moving period in 30 minutes', () => {
  it.each([
    ['the default period', 'default' as const, 1],
    ['a week', week, 1],
    ['2 hours', twoHours, 6],
    ['a year', year, 1],
  ])('%s: as many as the default period', async (_, interval, windows) => {
    const { chart } = await setup(interval)
    chart()
    // Four series, at each synchronisation
    expect(await count(30)).toBe(120)
    // Before, each synchronisation asked another period
    expect(periods()).toBe(windows)
  })

  it.each([
    ['the default period', 'default' as const, 0],
    ['a week', week, 0],
    ['2 hours', twoHours, 20],
    ['a year', year, 0],
  ])(
    '%s: values that do not change are not asked at each synchronisation',
    async (_, interval, expected) => {
      const { chart } = await setup(interval, { policies: [] })
      chart()
      expect(await count(30)).toBe(expected)
    },
  )

  it('a hidden page asks nothing until the window moved by a clear part', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get')
    const { chart } = await setup(week)
    chart()
    await vi.advanceTimersByTimeAsync(2000)
    visibility.mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(await count(30)).toBe(0)
  })
})

describe('a moving period', () => {
  const lastTime = (series?: { data?: { x: unknown }[] }) =>
    Number(series?.data?.at(-1)?.x)

  it.each([
    ['2 hours', twoHours],
    ['a week', week],
  ])('has new values at each synchronisation: %s', async (_, interval) => {
    const { chart, store } = await setup(interval)
    const { series, loadStatus } = chart()
    await vi.advanceTimersByTimeAsync(2000)
    for (let minute = 1; minute <= 15; minute++) {
      await minutes(1)
      expect(lastTime(series.value['1'])).toBe(now + minute * MINUTE)
      expect(store.endTime).toEqual(new Date(now + minute * MINUTE))
      // The texts name the period that is shown
      expect(loadStatus.value.period).toEqual([store.startTime, store.endTime])
    }
  })

  it('asks another choice at once, and drops the answer for the old one', async () => {
    const { chart, store } = await setup(week)
    const { series } = chart()
    await vi.advanceTimersByTimeAsync(100)
    expect(sent).toHaveLength(4)
    store.selectPeriod({ interval: twoHours })
    await vi.advanceTimersByTimeAsync(10)
    expect(sent).toHaveLength(8)
    await vi.advanceTimersByTimeAsync(150)
    // The first answers would have been there
    expect(series.value['1']).toBeUndefined()
    await vi.advanceTimersByTimeAsync(100)
    // From 10:00:01, as it was chosen a second after the hour
    expect(Number(series.value['1'].data?.[0].x)).toBe(
      Date.parse('2026-10-29T10:01:00Z'),
    )

    store.selectDays(['2026-10-01', '2026-10-02'])
    await vi.advanceTimersByTimeAsync(10)
    expect(sent).toHaveLength(12)
    expect(store.requestWindow).toEqual({
      startTime: store.startTime,
      endTime: store.endTime,
    })
  })

  it('keeps the zoom of a chart while the period moves', async () => {
    const { store } = await setup(twoHours)
    const period = () => [store.startTime!, store.endTime!] as [Date, Date]
    const { visibleDomain } = scope.run(() =>
      useChartZoom({
        period,
        periodKey: () => Number(period()[1]) - Number(period()[0]),
      }),
    )!
    const zoomed: [Date, Date] = [
      new Date(now - 60 * MINUTE),
      new Date(now - 30 * MINUTE),
    ]
    visibleDomain.value = zoomed
    await minutes(30)
    expect(visibleDomain.value).toEqual(zoomed)
  })

  it('waits for an answer that takes longer than a minute', async () => {
    answerDelay = 1.5 * MINUTE
    const { chart } = await setup(week)
    const { series } = chart()
    await minutes(4)
    expect(series.value['1'].data?.length).toBeGreaterThan(0)
  })

  it('keeps the extra rows of the table', async () => {
    const { table, store } = await setup(twoHours)
    const { series, loadMore, beforeStartTimeCount } = table()
    const firstTime = () => Number(series.value['1'].data?.[0].x)
    await vi.advanceTimersByTimeAsync(2000)
    expect(firstTime()).toBe(Date.parse('2026-10-29T10:01:00Z'))

    loadMore('before')
    await vi.advanceTimersByTimeAsync(2000)
    const first = firstTime()
    expect(first).toBeLessThan(Date.parse('2026-10-29T09:45:00Z'))
    await minutes(30)
    expect(firstTime()).toBe(first)
    expect(lastTime(series.value['1'])).toBe(now + 30 * MINUTE)
    expect(beforeStartTimeCount.value).toBe(20)

    store.selectPeriod({ interval: week })
    expect(beforeStartTimeCount.value).toBe(0)
  })
})
