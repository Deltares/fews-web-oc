import { describe, expect, it } from 'vite-plus/test'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import { getSeriesIdentity } from '@/lib/timeseries/seriesIdentity'
import {
  findPreviousRun,
  getNameWithoutIndex,
  getSeriesOfRun,
  type ModelRun,
} from './previousRun'

const run = (id: string, time0: string, options: object = {}) =>
  ({
    id,
    time0: `2026-12-${time0}:00:00Z`,
    dispatchTime: `2026-12-${time0}:30:00Z`,
    status: 'completed fully successful',
    workflowId: 'coastal',
    forecast: true,
    ...options,
  }) as ModelRun

describe('findPreviousRun', () => {
  const current = run('current', '26T08')

  it('takes the last T0 before that of the run', () => {
    const runs = [
      current,
      run('first', '25T08'),
      run('second', '25T20'),
      run('same T0', '26T08'),
      run('later', '26T20'),
    ]
    expect(findPreviousRun(current, runs)?.id).toBe('second')
  })

  it('takes the last one that was started for a T0', () => {
    const again = { dispatchTime: '2026-12-26T01:00:00Z' }
    const runs = [run('again', '25T20', again), run('first', '25T20')]
    expect(findPreviousRun(current, runs)?.id).toBe('again')
  })

  it.each([
    ['is running', { status: 'running' }],
    ['failed', { status: 'failed' }],
    ['is of another workflow', { workflowId: 'inland' }],
    ['has a what-if scenario', { whatIfScenarioId: 'dry' }],
    ['has a what-if scenario by its other name', { whatIfId: 'dry' }],
    ['is not a forecast', { forecast: false }],
    ['has a what-if template', { whatIfTemplateId: 'gates' }],
  ])('leaves out a run that %s', (_, options) => {
    expect(
      findPreviousRun(current, [run('other', '25T20', options)]),
    ).toBeUndefined()
  })

  it('finds a run with the same what-if settings', () => {
    const settings = { whatIfTemplateId: 'gates', whatIfScenarioId: 'dry' }
    const runs = [run('plain', '25T20'), run('dry', '25T08', settings)]
    expect(findPreviousRun(run('current', '26T08', settings), runs)?.id).toBe(
      'dry',
    )
  })
})

describe('findPreviousRun of a what-if run', () => {
  const current = run('current', '26T08', { whatIfScenarioId: 'dry' })

  it.each([
    ['without a scenario', {}],
    ['with another scenario', { whatIfScenarioId: 'wet' }],
    ['with another scenario by its other name', { whatIfId: 'wet' }],
  ])('does not take a run %s', (_, options) => {
    expect(
      findPreviousRun(current, [run('other', '25T20', options)]),
    ).toBeUndefined()
  })

  it('takes one with the same scenario, by either name', () => {
    const other = run('other', '25T20', { whatIfId: 'dry' })
    expect(findPreviousRun(current, [other])).toBe(other)
  })
})

describe('getSeriesOfRun', () => {
  const series = (key: string, name: string, options: object = {}) =>
    ({
      name,
      dataResources: [key],
      locationId: 'north',
      taskRunId: 'run-1',
      ...options,
    }) as ChartSeries
  const display = (options: object = {}) =>
    ({
      plotId: 'plot',
      title: 'Plot',
      index: 0,
      requests: ['a', 'b', 'c', 'd'].map((key) => ({
        key,
        request: `?${key}`,
      })),
      subplots: [
        {
          series: [
            series('a', 'Flow [2]'),
            series('b', 'Flow raw [2]'),
            series('c', 'Flow [1]', { taskRunId: 'run-2' }),
            series('d', 'Flow [2]', { locationId: 'south' }),
          ],
        },
      ],
      ...options,
    }) as DisplayConfig
  const item = series('x', 'Flow [1]')

  it('gives the series of the run at the location, by name first', () => {
    expect(getSeriesOfRun([display()], display(), item, 'run-1')).toEqual({
      sameName: ['?a'],
      others: ['?b'],
    })
  })

  it('finds a plot without an id of its own by title and place', () => {
    const displays = [
      display({ plotId: 'x', title: 'Other' }),
      display({ plotId: 'y' }),
    ]
    expect(getSeriesOfRun(displays, display(), item, 'run-1').sameName).toEqual(
      ['?a'],
    )
    expect(
      getSeriesOfRun(displays.slice(0, 1), display(), item, 'run-1'),
    ).toEqual({ sameName: [], others: [] })
  })
})

it('leaves the number of the run out of a name', () => {
  expect(getNameWithoutIndex('Flow [2] Forecast')).toBe('Flow Forecast')
})

describe('getSeriesIdentity', () => {
  const header = {
    type: 'instantaneous',
    moduleInstanceId: 'model',
    locationId: 'north',
    parameterId: 'Q',
    qualifierId: ['a', 'b'],
    timeStep: { unit: 'hour', multiplier: '1' },
  } as unknown as Parameters<typeof getSeriesIdentity>[0]
  const isSame = (options: object) =>
    getSeriesIdentity({ ...header, ...options }) === getSeriesIdentity(header)

  it('does not depend on the run or the order of the qualifiers', () => {
    expect(isSame({ qualifierId: ['b', 'a'], startDate: 'x' })).toBe(true)
  })

  it.each([
    { qualifierId: ['a'] },
    { moduleInstanceId: 'other' },
    { parameterId: 'H' },
    { timeStep: { unit: 'day' } },
    { ensembleMemberId: '1' },
  ])('is another one with %j', (options) => {
    expect(isSame(options)).toBe(false)
  })
})
