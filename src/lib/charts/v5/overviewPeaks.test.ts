import type {
  TimeSeriesDisplaySubplotItem,
  TimeSeriesParameter,
} from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { Crossing } from '@/lib/thresholds/model'
import type { Series } from '@/lib/timeseries/timeSeries'
import {
  findParameter,
  findPeakCharts,
  getOverviewPeaks,
  getPeakPlace,
  isConverted,
  isSamePeakValue,
  type OverviewPeak,
} from './overviewPeaks'

const crossing = (options: Partial<Crossing> = {}): Crossing => ({
  locationId: 'north',
  parameterId: 'H.fc',
  levelId: 'high',
  icon: '',
  severity: 2,
  maxValue: 4.5,
  maxValueTime: '2026-01-03T08:00:00Z',
  ...options,
})

const parameters = [
  { id: 'H_fc', shortName: 'H.fc', parameterGroup: 'level' },
  { id: 'H_sim', shortName: 'H.sim', parameterGroup: 'level' },
  { id: 'Q_fc', shortName: 'Q', parameterGroup: 'flow' },
  { id: 'Q_sim', shortName: 'Q', parameterGroup: 'flow' },
] as TimeSeriesParameter[]

function toSeries(
  parameter: string,
  values: number[],
  locationId = 'north',
  step = 1000,
) {
  return {
    header: { parameter, locationId, timeStep: { unit: 'second' } },
    data: values.map((y, x) => ({ x: new Date(x * step), y, flag: '0' })),
  } as unknown as Series
}

const toChart = (...requests: string[]) =>
  timeSeriesDisplayToChartConfig({
    items: requests.map((request) => ({
      request,
      type: 'line',
      lineStyle: 'solid',
      yAxis: { axisPosition: 'left' },
    })) as TimeSeriesDisplaySubplotItem[],
  })

const [peak] = getOverviewPeaks([crossing()], 0)

describe('getOverviewPeaks', () => {
  it('has each peak once, the highest level first', () => {
    const peaks = getOverviewPeaks(
      [
        crossing({ severity: 1 }),
        crossing({ severity: 3 }),
        crossing({ severity: 5, locationId: 'south' }),
        crossing({ severity: 0, locationId: 'west' }),
        crossing({ maxValue: undefined }),
        crossing({ maxValueTime: undefined }),
      ],
      0,
    )
    expect(
      peaks.map(({ locationId, severity }) => [locationId, severity]),
    ).toEqual([
      ['south', 5],
      ['north', 3],
    ])
    expect(getOverviewPeaks([], 0)).toEqual([])
  })
})

describe('the order of peaks of one level', () => {
  it('is the soonest ahead first, then the latest that has passed', () => {
    const days = ['01', '02', '04', '03', '05']
    const peaks = getOverviewPeaks(
      days.map((day) => crossing({ maxValueTime: `2026-01-${day}T00:00:00Z` })),
      Date.parse('2026-01-02T12:00:00Z'),
    )
    expect(peaks.map(({ time }) => new Date(time).getUTCDate())).toEqual([
      3, 4, 5, 2, 1,
    ])
  })
})

describe('isConverted', () => {
  const level = {
    id: 'H',
    usesDatum: 'true',
    unit: 'm',
  } as TimeSeriesParameter
  const none = { convertDatum: false, useDisplayUnits: true }

  it('is so for a datum or unit that only the chart has', () => {
    expect(isConverted(level, none)).toBe(false)
    expect(isConverted(level, { ...none, convertDatum: true })).toBe(true)
    // Not known: it can use one
    expect(isConverted(undefined, { ...none, convertDatum: true })).toBe(true)
    expect(
      isConverted(
        { ...level, usesDatum: 'false' },
        { ...none, convertDatum: true },
      ),
    ).toBe(false)
    const feet = { ...level, displayUnit: 'ft' }
    expect(isConverted(feet, none)).toBe(true)
    expect(isConverted(feet, { ...none, useDisplayUnits: false })).toBe(false)
  })
})

describe('findParameter', () => {
  it('finds an id, or a short name of only one parameter', () => {
    expect(findParameter('H_fc', parameters)?.id).toBe('H_fc')
    expect(findParameter('H.fc', parameters)?.id).toBe('H_fc')
    expect(findParameter('Q', parameters)).toBeUndefined()
    expect(findParameter(undefined, parameters)).toBeUndefined()
  })
})

describe('findPeakCharts', () => {
  const forecast = toChart('forecast')
  const simulated = toChart('simulated')
  const flow = toChart('flow')
  const south = toChart('south')
  const resources = {
    forecast: toSeries('H_fc', []),
    simulated: toSeries('H_sim', []),
    flow: toSeries('Q_fc', []),
    south: toSeries('H_fc', [], 'south'),
  }
  const find = (...charts: ReturnType<typeof toChart>[]) =>
    findPeakCharts(peak, charts, resources, parameters)

  it('has only the charts with the parameter at the location', () => {
    expect(find(simulated, flow, south, forecast)).toEqual({
      charts: [forecast],
      hasParameter: true,
    })
  })

  it('has those of the same group when no chart has the parameter', () => {
    expect(find(simulated, flow, south)).toEqual({
      charts: [simulated],
      hasParameter: false,
    })
    expect(find(flow, south).charts).toEqual([])
  })

  it('has none by group when the parameters are not known', () => {
    expect(findPeakCharts(peak, [simulated], resources, []).charts).toEqual([])
  })
})

describe('isSamePeakValue', () => {
  it('allows for rounding only', () => {
    expect(isSamePeakValue(123.54, 123.5449)).toBe(true)
    expect(isSamePeakValue(123.54, 123.535)).toBe(true)
    expect(isSamePeakValue(123.54, 123.55)).toBe(false)
    // One decimal can be a value of its own, not a rounded one
    expect(isSamePeakValue(123.5, 123.54)).toBe(false)
    expect(isSamePeakValue(1.23456, 1.23457)).toBe(false)
    expect(isSamePeakValue(5, 5)).toBe(true)
  })
})

describe('getPeakPlace', () => {
  const chart = toChart('a', 'b')
  const status = {
    keys: ['a', 'b'],
    pendingKeys: [],
    failedKeys: [],
    retryingKeys: [],
    dataKeys: {},
    retry: () => undefined,
  } as SeriesLoadStatus
  const day = (text: string) => new Date(`2026-01-${text}T00:00:00Z`)

  function getPlace(
    values: number[],
    options: Partial<SeriesLoadStatus> = {},
    period: [Date, Date] = [day('01'), day('05')],
    visible?: [Date, Date],
    of: OverviewPeak = peak,
  ) {
    return getPeakPlace(of, {
      charts: [chart],
      resources: { a: toSeries('H_fc', values), b: toSeries('H_fc', [1]) },
      period,
      visible,
      status: { ...status, ...options },
    })
  }

  it('is before or after the period, whatever is loaded', () => {
    const pending = { pendingKeys: ['a', 'b'] }
    expect(getPlace([], pending, [day('01'), day('02')])).toBe('after')
    expect(getPlace([], pending, [day('04'), day('05')])).toBe('before')
  })

  it('is nowhere when a series has the value', () => {
    expect(getPlace([1, 4.5])).toBeUndefined()
    expect(getPlace([1, 4.504])).toBeUndefined()
  })

  it('has no value only when everything is loaded', () => {
    expect(getPlace([1, 4.4])).toBe('noValue')
    expect(getPlace([1], { pendingKeys: ['b'] })).toBe('unknown')
    expect(getPlace([1], { failedKeys: ['b'] })).toBe('unknown')
    expect(getPlace([1], { keys: ['a'] })).toBe('unknown')
    expect(getPlace([1], { period: [day('01'), day('02')] })).toBe('unknown')
  })

  it('does not say so when the chart leaves values out or converts', () => {
    const options = {
      charts: [toChart('a')],
      period: [day('01'), day('05')] as [Date, Date],
      status: { ...status, keys: ['a'] },
    }
    const of = (step: number) => ({
      a: toSeries('H_fc', [1, 2], 'north', step),
    })
    const place = (step: number, isComparable = true) =>
      getPeakPlace(peak, {
        ...options,
        resources: of(step),
        isComparable,
      })
    expect(place(1000)).toBe('noValue')
    expect(place(6000)).toBeUndefined()
    expect(place(1000, false)).toBeUndefined()
  })

  it('looks through the values once, not for each range that is shown', () => {
    let reads = 0
    const series = toSeries('H_fc', [1])
    const event = {
      x: day('03'),
      flag: '0',
      get y() {
        reads++
        return 1
      },
    }
    const resources = {
      a: { ...series, data: [event] } as unknown as Series,
    }
    const place = (end: string) =>
      getPeakPlace(peak, {
        charts: [toChart('a')],
        resources,
        period: [day('01'), day('05')],
        visible: [day('01'), day(end)],
        status: { ...status, keys: ['a'] },
      })
    expect(place('04')).toBe('noValue')
    const first = reads
    expect(place('05')).toBe('noValue')
    expect(reads).toBe(first)
    // Another answer is looked through again
    resources.a = toSeries('H_fc', [4.5])
    expect(place('05')).toBeUndefined()
  })

  it('is in a chart that the user moved to it', () => {
    const period: [Date, Date] = [day('01'), day('02')]
    const visible: [Date, Date] = [day('02'), day('04')]
    expect(getPlace([4.5], {}, period, visible)).toBeUndefined()
  })
})
