// @vitest-environment jsdom
import { effectScope, nextTick, ref } from 'vue'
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
  pendingKeys = [] as string[],
  /** Without values: nothing is known of these series */
  missing = [] as string[],
  /** The end of the values, when that is before the end of the display */
  loadedUntil = undefined as Date | undefined,
  /** The numbers of runs in the chart that are not in `runs` yet */
  unknown = [] as number[],
  /** The series of each run */
  names = ['Flow'],
} = {}) {
  const resources: Record<string, Series> = {
    ...Object.fromEntries(
      [...runs.map(({ index }) => index!), ...unknown].map((index) => [
        `flow-${index}`,
        createSeries(10 - index),
      ]),
    ),
    ...series,
  }
  const keys = Object.keys(resources)
  for (const key of missing) delete resources[key]
  const chart = {
    id: 'chart',
    series: names.flatMap((name) =>
      [...runs, ...unknown.map((index) => createRun(index))].map(
        ({ index, taskRunId }, place) => ({
          id: `${name.toLowerCase()}-${index}`,
          name: `${name} [${index}]`,
          type: 'line',
          dataResources: [`${name.toLowerCase()}-${index}`],
          taskRunId: displayRunIds?.[place] ?? taskRunId,
          thresholds: [{ value: 5, description: 'High' }],
        }),
      ),
    ),
  } as unknown as ChartConfig
  const period: [Date, Date] = [
    new Date(T0 - 12 * HOUR),
    new Date(T0 + 36 * HOUR),
  ]
  const status: SeriesLoadStatus = {
    keys,
    dataKeys: {},
    pendingKeys,
    failedKeys,
    retryingKeys: [],
    period: loadedUntil ? [period[0], loadedUntil] : period,
    requestedPeriod: period,
    retry: () => {},
  }
  const viewKey = ref('north')
  const pickedRunIds = ref(picked)
  const hasPreviousRun = ref(false)
  scope = effectScope()
  const comparison = scope.run(() =>
    useRunComparison({
      enabled: true,
      viewKey,
      charts: [chart],
      runs,
      pickedRunIds,
      hasPreviousRun,
      forecastLegend: undefined,
      series: resources,
      status,
      period,
      added,
    }),
  )!
  return { ...comparison, viewKey, pickedRunIds, hasPreviousRun }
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
      state: 'loaded',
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
    expect(failed.state.value).toEqual({ type: 'notLoaded', run: '[2], [3]' })
    const { value: one } = setup({ picked, failedKeys: ['flow-3'] }).state
    if (one?.type !== 'several') throw new Error('No table')
    expect(one.runs.map(({ state }) => state)).toEqual([
      'loaded',
      'loaded',
      'failed',
    ])
    expect(one.comparison.runs[2].type).toBe('noValues')
  })

  it.each([
    ['loading', { pendingKeys: ['flow-3'] }],
    ['failed', { failedKeys: ['flow-3'] }],
    ['loaded', {}],
  ])('names a run without a series, which is %s', (state, options) => {
    const { value: result } = setup({
      picked: ['run-2'],
      missing: ['flow-3'],
      ...options,
    }).state
    if (result?.type !== 'several') throw new Error('No table')
    expect(getNames(result)).toEqual(['[1]', '[2]', '[3]'])
    expect(result.runs[2].state).toBe(state)
    expect(result.comparison.runs[2].type).toBe('noValues')
    // Not a word of all runs
    expect(result.comparison.isBelowLowLevels).toBe(false)
  })

  it('names a run of which only the number is known', () => {
    const runs = [createRun(1), createRun(2)]
    const { isOn, state } = setup({
      runs,
      unknown: [3],
      picked: ['run-3'],
      missing: ['flow-3'],
      pendingKeys: ['flow-3'],
    })
    expect(isOn.value).toBe(true)
    if (state.value?.type !== 'several') throw new Error('No table')
    expect(state.value.runs[2]).toEqual({
      name: '[3]',
      title: '[3]',
      state: 'loading',
    })
  })

  it('has a run that is not loaded only with the series of its name', () => {
    const header = { identity: 'level', unit: 'm' }
    const { choices, choice, state } = setup({
      names: ['Flow', 'Level'],
      series: Object.fromEntries(
        [1, 2, 3].map((index) => [
          `level-${index}`,
          createSeries(4, { header }),
        ]),
      ),
      picked: ['run-2'],
      missing: ['level-3'],
      failedKeys: ['level-3'],
    })
    expect(choices.value.map(({ value }) => value)).toEqual(['flow', 'level'])
    choice.value = 'level'
    if (state.value?.type !== 'several') throw new Error('No table')
    expect(state.value.runs[2].state).toBe('failed')
    choice.value = 'flow'
    if (state.value?.type !== 'several') throw new Error('No table')
    expect(state.value.runs[2].state).toBe('loaded')
  })

  it('does not say that a run ends where only the loaded values end', () => {
    // After a zoom to before the peak of all runs
    const until = new Date(T0 + 12 * HOUR)
    const values = [1, 2, 3].map((index) => {
      const series = createSeries(1)
      const data = series.data!.filter(({ x }) => Number(x) <= Number(until))
      return [`flow-${index}`, { ...series, data }]
    })
    const get = (loadedUntil?: Date) => {
      const { value } = setup({
        picked: ['run-2'],
        series: Object.fromEntries(values) as Record<string, Series>,
        loadedUntil,
      }).state
      if (value?.type !== 'several') throw new Error('No table')
      return value.comparison.runs.map(({ maximum }) => maximum?.endsAt)
    }
    expect(get(until)).toEqual([undefined, undefined, undefined])
    expect(get()).toEqual(Array(3).fill(until.getTime()))
  })

  it.each(['loading', 'failed'] as const)(
    'does not compare values of the previous run of another period: %s',
    (state) => {
      const { value: result } = setup({
        picked: ['run-2'],
        added: {
          taskRunId: 'run-9',
          t0: new Date(T0 - 24 * HOUR),
          sourceKey: 'flow-1',
          key: 'previous',
          series: createSeries(3),
          state,
        },
      }).state
      if (result?.type !== 'several') throw new Error('No table')
      expect(result.runs[3].state).toBe(state)
      expect(result.comparison.runs[3]).toEqual({
        type: 'noValues',
        passages: [],
      })
    },
  )

  it('starts with a series that has a forecast, not with a hindcast', () => {
    const toHindcast = () => {
      const series = createSeries(8, {
        header: { identity: 'hindcast', unit: 'm³/s' },
      })
      series.data = series.data!.filter(({ x }) => Number(x) < T0 - 3 * HOUR)
      return series
    }
    const { choice, choices, state } = setup({
      names: ['Hindcast', 'Flow'],
      series: Object.fromEntries(
        [1, 2, 3].map((index) => [`hindcast-${index}`, toHindcast()]),
      ),
      picked: ['run-2'],
    })
    expect(choices.value).toHaveLength(2)
    expect(choice.value).toBe('flow')
    expect(state.value?.type).toBe('several')
  })

  it('starts with a forecast when the first run has none in this period', () => {
    const toHindcast = (index: number) => {
      const series = createSeries(8, {
        header: { identity: 'hindcast', unit: 'm³/s' },
      })
      const t0 = T0 - (index - 1) * 6 * HOUR
      series.data = series.data!.filter(({ x }) => Number(x) <= t0)
      return series
    }
    const late = createRun(1, { t0: new Date(T0 + 48 * HOUR) })
    const { choice } = setup({
      runs: [late, createRun(2), createRun(3)],
      names: ['Hindcast', 'Flow'],
      series: Object.fromEntries(
        [1, 2, 3].map((index) => [`hindcast-${index}`, toHindcast(index)]),
      ),
      picked: ['run-2'],
    })
    expect(choice.value).toBe('flow')
  })

  it('compares the others when the first run has no forecast values', () => {
    // As after a zoom to the time before its T0, which is after all values
    const late = createRun(1, { t0: new Date(T0 + 48 * HOUR) })
    const { state } = setup({
      runs: [late, createRun(2), createRun(3)],
      picked: ['run-2'],
    })
    const { value } = state
    if (value?.type !== 'several') throw new Error(value?.type)
    expect(value.comparison.runs.map(({ type }) => type)).toEqual([
      'noValues',
      'compared',
      'compared',
    ])
    expect(value.comparison.start).toBe(T0 - 6 * HOUR)
    expect(value.comparison.levels).toHaveLength(1)
  })

  it('stays off in the display where the user switched it off', async () => {
    const { isOn, toggle, viewKey, pickedRunIds } = setup({
      picked: ['run-2'],
    })
    toggle()
    expect(isOn.value).toBe(false)
    pickedRunIds.value = ['run-2', 'run-3']
    await nextTick()
    expect(isOn.value).toBe(false)
    viewKey.value = 'south'
    await nextTick()
    expect(isOn.value).toBe(false)
    pickedRunIds.value = ['run-2']
    pickedRunIds.value = ['run-2', 'run-3']
    await nextTick()
    expect(isOn.value).toBe(true)
    viewKey.value = 'north'
    await nextTick()
    expect(isOn.value).toBe(false)
  })

  it('is on for a previous run that the display has already', async () => {
    const { isOn, hasPreviousRun, toggle } = setup()
    expect(isOn.value).toBe(false)
    hasPreviousRun.value = true
    await nextTick()
    expect(isOn.value).toBe(true)
    hasPreviousRun.value = false
    await nextTick()
    expect(isOn.value).toBe(false)
    // Also after it was switched off, as the user asks for it now
    toggle()
    toggle()
    expect(isOn.value).toBe(false)
    hasPreviousRun.value = true
    await nextTick()
    expect(isOn.value).toBe(true)
  })
})
