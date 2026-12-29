// @vitest-environment jsdom
import { effectScope, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { Series } from '@/lib/timeseries/timeSeries'
import { useRunComparison, type AddedRun, type RunComparisonState } from '.'

vi.mock('vue-i18n', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useI18n: () => ({ t: (key: string) => key, locale: ref('en') }),
}))
vi.mock('@/services/useDisplayDateFormat', () => ({
  useDisplayDateFormat: () => ({
    d: (date: Date | number, format: string) =>
      new Date(date).toISOString().slice(0, format === 'year' ? 4 : 13),
  }),
}))

const HOUR = 3_600_000
const T0 = Date.UTC(2026, 11, 28)

const createRun = (index: number, other: Partial<DisplayRun> = {}) =>
  ({
    key: `run-${index}`,
    taskRunId: `run-${index}`,
    index,
    name: 'Example model',
    workflowId: 'model',
    t0: new Date(T0 - (index - 1) * 6 * HOUR),
    ...other,
  }) as DisplayRun

const createSeries = (peak: number, other: object = {}) =>
  ({
    header: { identity: 'flow', unit: 'm³/s' },
    data: Array.from({ length: 48 }, (_, hour) => ({
      x: new Date(T0 + (hour - 12) * HOUR),
      y: hour === 30 ? peak : 1,
      flag: '0',
    })),
    ...other,
  }) as unknown as Series

function setup({
  runs = [createRun(1), createRun(2), createRun(3)],
  series = {} as Record<string, Series>,
  picked = [] as string[],
  added = undefined as AddedRun | undefined,
  /** The runs that the display was made with, when those are others */
  displayRunIds = undefined as string[] | undefined,
  failedKeys = [] as string[],
} = {}) {
  const resources = {
    ...Object.fromEntries(
      runs.map(({ index }) => [`flow-${index}`, createSeries(10 - index!)]),
    ),
    ...series,
  }
  const chart = {
    id: 'chart',
    series: runs.map(({ index, taskRunId }, place) => ({
      id: `flow-${index}`,
      name: `Flow [${index}]`,
      type: 'line',
      dataResources: [`flow-${index}`],
      taskRunId: displayRunIds?.[place] ?? taskRunId,
      thresholds: [{ value: 5, description: 'High' }],
    })),
  } as unknown as ChartConfig
  const period: [Date, Date] = [
    new Date(T0 - 12 * HOUR),
    new Date(T0 + 36 * HOUR),
  ]
  const status: SeriesLoadStatus = {
    keys: Object.keys(resources),
    dataKeys: {},
    pendingKeys: [],
    failedKeys,
    retryingKeys: [],
    period,
    requestedPeriod: period,
    retry: () => {},
  }
  const viewKey = ref('north')
  scope = effectScope()
  const comparison = scope.run(() =>
    useRunComparison({
      enabled: true,
      viewKey,
      charts: [chart],
      runs,
      pickedRunIds: picked,
      forecastLegend: undefined,
      series: resources,
      status,
      period,
      added,
    }),
  )!
  return { ...comparison, viewKey }
}
let scope = effectScope()
afterEach(() => scope.stop())

const getNames = (state: RunComparisonState | undefined) =>
  state && 'runs' in state ? state.runs.map(({ name }) => name) : undefined

describe('useRunComparison', () => {
  it('names values of a newer run after that run', () => {
    const t0 = new Date(T0 + 6 * HOUR)
    const newer = createSeries(9)
    newer.header.forecastDate = t0
    const { state } = setup({
      runs: [
        createRun(1, { key: `1:${t0.getTime()}`, taskRunId: undefined, t0 }),
        createRun(2),
        createRun(3),
      ],
      displayRunIds: ['run-1', 'run-2', 'run-3'],
      series: { 'flow-1': newer },
      picked: ['run-2'],
    })
    expect(getNames(state.value)).toEqual(['[1]', '[2]', '[3]'])
    expect(state.value).toMatchObject({
      runs: [{ title: '[1] 2026-12-28T06' }, {}, {}],
    })
  })

  it('is not there with one run', () => {
    const { isAvailable, state } = setup({ runs: [createRun(1)] })
    expect(isAvailable.value).toBe(false)
    expect(state.value).toBeUndefined()
  })

  it('is on by itself only for runs that the user picked', () => {
    const { isAvailable, isOn, state, toggle } = setup()
    expect([isAvailable.value, isOn.value]).toEqual([true, false])
    expect(state.value).toBeUndefined()
    toggle()
    expect(state.value?.type).toBe('several')

    const picked = setup({ picked: ['run-2'] })
    expect(picked.isOn.value).toBe(true)
    picked.toggle()
    expect(picked.isOn.value).toBe(false)
  })

  it('compares two runs as before, and more in the order of their numbers', () => {
    const two = setup({
      runs: [createRun(1), createRun(2)],
      picked: ['run-2'],
    }).state.value
    expect(two?.type).toBe('two')
    expect(getNames(two)).toEqual(['[1]', '[2]'])

    const { value: several } = setup({
      runs: [createRun(3), createRun(1), createRun(2)],
      picked: ['run-2'],
    }).state
    expect(getNames(several)).toEqual(['[1]', '[2]', '[3]'])
    if (several?.type !== 'several') throw new Error('No table')
    expect(
      several.comparison.runs.map(({ difference }) => difference?.value),
    ).toEqual([undefined, -1, -2])
  })

  it('says which run is a what-if, and the model when that is another one', () => {
    const { value: state } = setup({
      runs: [
        createRun(1),
        createRun(2, { isWhatIf: true, workflowId: 'other', name: 'Other' }),
      ],
      picked: ['run-2'],
    }).state
    if (state?.type !== 'two') throw new Error('Not compared')
    expect(state.runs.map(({ title }) => title)).toEqual([
      '[1] 2026-12-28T00 Example model',
      '[2] runNotice.whatIf 2026-12-27T18 Other',
    ])
  })

  it('has the previous run as one more, unless it is there already', () => {
    const getAdded = (taskRunId: string): AddedRun => ({
      taskRunId,
      t0: new Date(T0 - 24 * HOUR),
      sourceKey: 'flow-1',
      key: 'previous',
      series: createSeries(3),
    })
    const options = {
      runs: [createRun(1), createRun(2)],
      picked: ['run-2'],
    }
    expect(
      getNames(setup({ ...options, added: getAdded('run-9') }).state.value),
    ).toEqual(['[1]', '[2]', 'previousRun.show'])
    expect(
      getNames(setup({ ...options, added: getAdded('run-2') }).state.value),
    ).toEqual(['[1]', '[2]'])
  })

  it('does not compare ensembles, and says so', () => {
    const ensemble = { ensemble: { requestKey: 'none', memberId: '1' } }
    const one = setup({
      series: { 'flow-3': createSeries(1, ensemble) },
      picked: ['run-2'],
    })
    expect(getNames(one.state.value)).toEqual(['[1]', '[2]'])
    expect(one.hasEnsembles.value).toBe(true)

    const all = setup({
      series: Object.fromEntries(
        [1, 2, 3].map((index) => [`flow-${index}`, createSeries(1, ensemble)]),
      ),
      picked: ['run-2'],
    })
    expect(all.isAvailable.value).toBe(true)
    expect(all.state.value).toEqual({ type: 'onlyEnsembles' })
  })

  it('says why runs are not compared', () => {
    const header = { identity: 'flow', unit: 'ft³/s' }
    const picked = ['run-2']
    const { state } = setup({
      series: { 'flow-2': createSeries(4, { header }) },
      picked,
    })
    expect(state.value?.type).toBe('otherUnit')

    const failed = setup({ picked, failedKeys: ['flow-2', 'flow-3'] })
    expect(failed.state.value?.type).toBe('notLoaded')
    const { value: one } = setup({ picked, failedKeys: ['flow-3'] }).state
    if (one?.type !== 'several') throw new Error('No table')
    expect(one.runs.map(({ isFailed }) => isFailed)).toEqual([
      false,
      false,
      true,
    ])
    expect(one.comparison.runs[2].type).toBe('noValues')
  })
})
