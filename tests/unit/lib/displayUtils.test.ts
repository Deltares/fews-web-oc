import { reactive } from 'vue'
import { describe, expect, it, vi } from 'vite-plus/test'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import type { ActionResult, ActionsResponse } from '@deltares/fews-pi-requests'
import {
  actionsResponseToDisplayConfig,
  addFilterPeriodToConfig,
  addIndexToKeys,
} from '@/lib/display/utils'

const { colors } = vi.hoisted(() => ({ colors: new Map<string, string>() }))
vi.mock('@/stores/taskRunColors', () => ({
  useTaskRunColorsStore: () => ({ getColor: (id: string) => colors.get(id) }),
}))

describe('addIndexToKeys', () => {
  it('uses a deterministic hash for each request', () => {
    const request = '/timeseries?documentVersion=1'
    const results = [{ requests: [{ request }] }] as ActionResult[]

    addIndexToKeys(results)

    expect(results[0].requests[0].key).toBe(
      bytesToHex(sha256(utf8ToBytes(request))),
    )
  })
})

describe('the colors of picked runs', () => {
  const OWN = 'rgba(34, 34, 34, 1)'
  const items = [
    {
      request: 'a',
      legend: 'Flow [1]',
      type: 'line',
      lineStyle: 'solid',
      visibleInPlot: true,
      color: '#111111',
    },
    {
      request: 'b',
      legend: 'Flow [2]',
      type: 'line',
      lineStyle: 'solid',
      visibleInPlot: true,
      color: '#222222',
      taskRunId: 'picked',
    },
  ]
  // As in the app, where the answer of FEWS is in a ref
  const response = () =>
    reactive({
      results: [
        {
          requests: [],
          config: { timeSeriesDisplay: { subplots: [{ items }] } },
        },
      ],
    }) as unknown as ActionsResponse

  it('are beside the own color of a series, each time again', () => {
    const answer = response()
    const getSeries = () =>
      actionsResponseToDisplayConfig(answer, undefined)[0].subplots[0].series
    expect(getSeries()[1].style.stroke).toBe(OWN)
    expect(getSeries()[1].ownStyle).toBeUndefined()

    for (const color of ['rgba(170, 0, 0, 1)', 'rgba(0, 170, 0, 1)']) {
      colors.set('picked', color)
      const [, picked] = getSeries()
      expect(picked.style.stroke).toBe(color)
      expect(picked.ownStyle?.style.stroke).toBe(OWN)
    }
    colors.clear()
    expect(getSeries()[1].style.stroke).toBe(OWN)
  })
})

describe('addFilterPeriodToConfig', () => {
  it('adds the requested period when the grid action config has no period', () => {
    const results = [
      {
        requests: [],
        config: { timeSeriesDisplay: { subplots: [] } },
      },
    ] as ActionResult[]

    addFilterPeriodToConfig(results, {
      layers: 'grid-layer',
      x: 1,
      y: 2,
      bbox: [0, 0, 2, 3],
      startTime: '2026-11-20T00:00:00.000Z',
      endTime: '2026-11-21T00:00:00.000Z',
    })

    expect(results[0].config?.timeSeriesDisplay?.period).toEqual({
      startDate: { date: '2026-11-20', time: '00:00:00' },
      endDate: { date: '2026-11-21', time: '00:00:00' },
    })
  })

  it('preserves a period provided by the backend', () => {
    const period = {
      startDate: { date: '2026-11-01', time: '00:00:00' },
      endDate: { date: '2026-11-10', time: '00:00:00' },
    }
    const results = [
      {
        requests: [],
        config: { timeSeriesDisplay: { period, subplots: [] } },
      },
    ] as ActionResult[]

    addFilterPeriodToConfig(results, {
      layers: 'grid-layer',
      x: 1,
      y: 2,
      bbox: [0, 0, 2, 3],
      startTime: '2026-11-20T00:00:00.000Z',
      endTime: '2026-11-21T00:00:00.000Z',
    })

    expect(results[0].config?.timeSeriesDisplay?.period).toBe(period)
  })

  it('adds the requested period to scalar display configs', () => {
    const results = [
      {
        requests: [],
        config: { scalar1DDisplay: { subplots: [] } },
      },
    ] as ActionResult[]

    addFilterPeriodToConfig(results, {
      layers: 'grid-layer',
      x: 1,
      y: 2,
      bbox: [0, 0, 2, 3],
      startTime: '2026-11-20T00:00:00.000Z',
      endTime: '2026-11-21T00:00:00.000Z',
    })

    expect(results[0].config?.scalar1DDisplay?.period).toEqual({
      startDate: { date: '2026-11-20', time: '00:00:00' },
      endDate: { date: '2026-11-21', time: '00:00:00' },
    })
  })

  it('does not convert invalid filter dates', () => {
    const results = [
      {
        requests: [],
        config: { timeSeriesDisplay: { subplots: [] } },
      },
    ] as ActionResult[]

    expect(() =>
      addFilterPeriodToConfig(results, {
        layers: 'grid-layer',
        x: 1,
        y: 2,
        bbox: [0, 0, 2, 3],
        startTime: 'invalid',
        endTime: 'invalid',
      }),
    ).not.toThrow()
    expect(results[0].config?.timeSeriesDisplay?.period).toBeUndefined()
  })
})
