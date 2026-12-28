import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import type { TimeSeriesDisplaySubplotItem } from '@deltares/fews-pi-requests'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { Series } from '@/lib/timeseries/timeSeries'
import { useSystemTimeStore } from '@/stores/systemTime'
import { useOverviewPeaks } from '.'

const crossing = (options: object = {}) => ({
  locationId: 'north',
  parameterId: 'H',
  levelId: 'high',
  icon: '',
  severity: 1,
  maxValue: 4,
  maxValueTime: '2026-01-05T08:00:00Z',
  ...options,
})

const mocks = vi.hoisted(() => ({
  crossings: [] as object[],
  parameters: undefined as object[] | undefined,
  request: {} as { stale?: boolean; checkedAt?: Date },
}))
vi.mock('@/stores/warningLevels', () => ({
  useWarningLevelsStore: () => ({
    crossings: mocks.crossings,
    levelOrder: [],
    request: mocks.request,
  }),
}))
vi.mock('@/stores/userSettings', () => ({
  useUserSettingsStore: () => ({ convertDatum: false, useDisplayUnits: true }),
}))
vi.mock('@/stores/parameters', () => ({
  useParametersStore: () => ({ parameters: mocks.parameters }),
}))
vi.mock('@/services/system-time', () => ({
  systemTimeAuthority: {
    syncFromBackend: () => new Promise(() => {}),
    now: () => new Date('2026-01-02T00:00:00Z'),
  },
}))

const day = (value: number) => new Date(Date.UTC(2026, 0, value))
const chart = timeSeriesDisplayToChartConfig({
  items: [
    {
      request: 'a',
      type: 'line',
      lineStyle: 'solid',
      yAxis: { axisPosition: 'left' },
    },
  ] as TimeSeriesDisplaySubplotItem[],
})

const createStatus = (pendingKeys: string[] = []): SeriesLoadStatus => ({
  keys: ['a'],
  pendingKeys,
  failedKeys: [],
  retryingKeys: [],
  dataKeys: {},
  retry: () => undefined,
})

describe('useOverviewPeaks', () => {
  let scope: EffectScope

  function setup(ownScope = scope) {
    const viewKey = ref('view')
    const status = ref(createStatus())
    const store = useSystemTimeStore()
    const peaks = ownScope.run(() =>
      useOverviewPeaks({
        viewKey,
        charts: [chart],
        series: {
          a: {
            header: {
              parameter: 'H',
              locationId: 'north',
              timeStep: { unit: 'hour' },
            },
            data: [{ x: day(1), y: 1, flag: '0' }],
          } as unknown as Series,
        },
        status,
        period: () => [store.startTime ?? day(1), store.endTime ?? day(3)],
        periodKey: () => String(store.periodSelectionCount),
        visible: undefined,
      }),
    )!
    return { viewKey, status, store, peaks }
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    setDisplayTimeZone('UTC')
    scope = effectScope()
    mocks.request = {}
    mocks.parameters = [{ id: 'H', name: 'Level' }]
    mocks.crossings = [crossing()]
  })
  afterEach(() => {
    scope.stop()
    setDisplayTimeZone(SYSTEM_TIME_ZONE)
  })

  it('extends the period up to the day after the peak, and back', () => {
    const { store, peaks } = setup()
    peaks.extendPeriod(peaks.messages.value[0])
    expect(store.customDays).toEqual(['2026-01-01', '2026-01-06'])
    expect(peaks.extension.value).toMatchObject({
      side: 'after',
      previousEdge: day(3),
    })
    peaks.restorePeriod()
    expect(store.selectedInterval).toBe('default')
    expect(peaks.extension.value).toBeUndefined()
  })

  it('goes back at once after two extensions', () => {
    mocks.crossings = [
      crossing({ severity: 2 }),
      crossing({ maxValueTime: '2026-01-09T00:00:00Z' }),
    ]
    const { store, peaks } = setup()
    peaks.extendPeriod(peaks.messages.value[0])
    const later = peaks.messages.value.find(({ place }) => place === 'after')!
    peaks.extendPeriod(later)
    expect(store.customDays).toEqual(['2026-01-01', '2026-01-10'])
    expect(peaks.extension.value?.previousEdge).toEqual(day(3))
    peaks.restorePeriod()
    expect(store.selectedInterval).toBe('default')
  })

  it.each(['view', 'scope'])('goes back when the %s goes', async (what) => {
    const { store, peaks, viewKey } = setup()
    peaks.extendPeriod(peaks.messages.value[0])
    if (what === 'view') viewKey.value = 'another'
    else scope.stop()
    await nextTick()
    expect(store.selectedInterval).toBe('default')
  })

  it('keeps the way back of the first of two charts', async () => {
    const other = effectScope()
    const first = setup()
    const second = setup(other)
    first.store.selectDays(['2026-01-01', '2026-01-02'])
    await nextTick()
    first.peaks.extendPeriod(first.peaks.messages.value[0])
    await nextTick()
    mocks.crossings = [crossing({ maxValueTime: '2026-01-09T00:00:00Z' })]
    second.peaks.extendPeriod({
      ...first.peaks.messages.value[0],
      peak: {
        ...first.peaks.messages.value[0]?.peak,
        time: Date.parse('2026-01-09T00:00:00Z'),
      },
      place: 'after',
    } as Parameters<typeof second.peaks.extendPeriod>[0])
    for (const { peaks } of [first, second]) {
      expect(peaks.extension.value).toMatchObject({
        side: 'after',
        day: day(10),
        previousEdge: new Date('2026-01-02T23:59:59.999Z'),
      })
    }
    // The first still needs the longer period when the second goes
    other.stop()
    expect(first.store.customDays).toEqual(['2026-01-01', '2026-01-10'])
    first.peaks.restorePeriod()
    expect(first.store.customDays).toEqual(['2026-01-01', '2026-01-02'])
  })

  it('leaves a period alone that the user selected after it', async () => {
    const { store, peaks, viewKey } = setup()
    peaks.extendPeriod(peaks.messages.value[0])
    store.selectDays(['2026-01-02', '2026-01-08'])
    expect(peaks.extension.value).toBeUndefined()
    viewKey.value = 'another'
    await nextTick()
    expect(store.customDays).toEqual(['2026-01-02', '2026-01-08'])
  })

  it('keeps what it said while the same values load again', () => {
    mocks.crossings = [crossing({ maxValueTime: '2026-01-02T00:00:00Z' })]
    const { status, peaks, store } = setup()
    status.value = createStatus(['a'])
    expect(peaks.messages.value).toEqual([])
    status.value = createStatus()
    expect(peaks.messages.value[0].place).toBe('noValue')
    status.value = createStatus(['a'])
    expect(peaks.messages.value[0].place).toBe('noValue')

    // Also when the period has moved, but not for another choice
    store.endTime = new Date(day(3).getTime() + 60_000)
    expect(peaks.messages.value[0].place).toBe('noValue')
    store.notifyPeriodSelected()
    expect(peaks.messages.value).toEqual([])
  })

  it('says nothing of another display of the location before it is loaded', () => {
    mocks.crossings = [crossing({ maxValueTime: '2026-01-02T00:00:00Z' })]
    const { status, peaks } = setup()
    status.value = { ...createStatus(), dataKeys: { a: 'first' } }
    expect(peaks.messages.value[0].place).toBe('noValue')
    const second = { dataKeys: { a: 'second' } }
    status.value = { ...createStatus(['a']), ...second }
    expect(peaks.messages.value).toEqual([])
    status.value = { ...createStatus(), ...second, failedKeys: ['a'] }
    expect(peaks.messages.value).toEqual([])
  })

  it('does not say that a value is missing without its parameter', () => {
    // Not loaded yet, or the request failed: its unit is not known
    mocks.parameters = undefined
    mocks.crossings = [crossing({ maxValueTime: '2026-01-02T00:00:00Z' })]
    expect(setup().peaks.messages.value).toEqual([])
    // A peak outside the period is not compared with any value
    mocks.crossings = [crossing()]
    expect(setup().peaks.messages.value[0].place).toBe('after')
  })

  it('says since when the overview is not updated', () => {
    const checkedAt = day(1)
    mocks.request = { stale: false, checkedAt }
    expect(setup().peaks.staleSince.value).toBeUndefined()
    mocks.request = { stale: true, checkedAt }
    expect(setup().peaks.staleSince.value).toEqual(checkedAt)
  })
})
