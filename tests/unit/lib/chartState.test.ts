import { describe, expect, it } from 'vitest'
import { getChartState, type ChartState } from '@/lib/charts/chartState'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { Series } from '@/lib/timeseries/timeSeries'

const config = {
  series: [{ dataResources: ['level'] }, { dataResources: ['flow'] }],
} as ChartConfig

function status(patch: Partial<SeriesLoadStatus> = {}): SeriesLoadStatus {
  return {
    keys: ['level', 'flow'],
    pendingKeys: [],
    dataKeys: {},
    failedKeys: [],
    retryingKeys: [],
    refreshing: false,
    retry: () => {},
    ...patch,
  }
}

function series(values: Record<string, (number | null)[]>) {
  return Object.fromEntries(
    Object.entries(values).map(([id, data]) => [
      id,
      { data: data.map((y) => ({ x: 0, y })) },
    ]),
  ) as unknown as Record<string, Series>
}

/** An earlier result about the same series */
const was = (state: ChartState) => ({
  state,
  failedKeys: [],
  data: '[null,null]',
})

describe('getChartState', () => {
  const state = (
    values: Record<string, (number | null)[]>,
    patch?: Partial<SeriesLoadStatus>,
    options = { zoomed: false } as Parameters<typeof getChartState>[3],
  ) => getChartState(config, series(values), status(patch), options).state

  it('has values when one series has one', () => {
    expect(state({ level: [null], flow: [null, 1] })).toBe('ok')
  })

  it('finds the values of ensemble members and grid points', () => {
    expect(state({ 'level[0]': [1] })).toBe('ok')
  })

  it('has no values when all series are loaded and empty', () => {
    expect(state({ level: [null], flow: [] })).toBe('noValues')
  })

  it('waits for pending requests', () => {
    expect(state({ level: [] }, { pendingKeys: ['flow'] })).toBe('loading')
  })

  it('tells that a request failed, also next to loaded values', () => {
    expect(state({}, { failedKeys: ['flow'] })).toBe('failed')
    expect(
      getChartState(
        config,
        series({ level: [1] }),
        status({ failedKeys: ['flow'] }),
        { zoomed: false },
      ),
    ).toMatchObject({ state: 'ok', failedKeys: ['flow'] })
  })

  it('does not change because of a zoom or a refresh', () => {
    const empty = { level: [] }
    expect(state(empty, {}, { zoomed: true, previous: was('ok') })).toBe('ok')
    expect(state(empty, {}, { zoomed: true, previous: was('noValues') })).toBe(
      'noValues',
    )
    expect(
      state(
        empty,
        { refreshing: true },
        { zoomed: false, previous: was('ok') },
      ),
    ).toBe('ok')
  })

  it('has no state for series that are not requested', () => {
    expect(state({}, { keys: [] })).toBe('ok')
  })

  it('waits for the other requests before saying that one failed', () => {
    expect(
      state(series({}), { failedKeys: ['level'], pendingKeys: ['flow'] }),
    ).toBe('loading')
  })

  it('tells values that are all unreliable apart from no values', () => {
    const unreliable = {
      level: { data: [{ x: 0, y: 1, flag: '6' }] },
    } as unknown as Record<string, Series>

    for (const zoomed of [false, true]) {
      const options = { zoomed, previous: was('unreliable') }
      expect(getChartState(config, unreliable, status(), options).state).toBe(
        'unreliable',
      )
    }
  })

  it('stops at the first reliable value', () => {
    const unread = {
      get y(): number {
        throw new Error('read after a reliable value')
      },
    }
    const long = {
      level: { data: [{ x: 0, y: 1, flag: '0' }, unread] },
    } as unknown as Record<string, Series>

    expect(getChartState(config, long, status(), { zoomed: false }).state).toBe(
      'ok',
    )
  })
})
