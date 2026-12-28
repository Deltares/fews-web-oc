import type { TimeSeriesResponse } from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import {
  formatPointValue,
  getPointQuery,
  readPointValue,
  type PictureInfo,
} from '@/lib/map/pointValue'

const HOUR = 3_600_000
const start = Date.UTC(2026, 11, 26)
const at = (hour: number) => new Date(start + hour * HOUR)
const hourly = Array.from({ length: 49 }, (_, hour) => at(hour))
const point = { lng: 5, lat: 52 }

const info = (more: Partial<PictureInfo> = {}): PictureInfo => ({
  times: hourly,
  aggregationType: 'Accumulation',
  runStart: at(0),
  hasElevation: false,
  ...more,
})
const picture = (
  hour: number,
  more: Partial<AnimatedRasterLayerOptions> = {},
) => ({ name: 'rain', time: at(hour), elevation: 0, ...more })

interface Answer {
  hours: number[]
  value?: (hour: number) => string
  units?: string
  /** In hours; null for steps that are not regular */
  step?: number | null
}
function answer({
  hours,
  value = () => '0.1',
  units = 'mm',
  step = 1,
}: Answer): TimeSeriesResponse {
  const header = {
    missVal: '-999.0',
    units,
    timeStep: step
      ? { unit: 'second', multiplier: String(step * 3600) }
      : { unit: 'nonequidistant' },
  }
  const events = hours.map((hour) => {
    const [date, time] = at(hour).toISOString().split('T')
    return { date, time: time.slice(0, 8), value: value(hour), flag: '0' }
  })
  return { timeSeries: [{ header, events }] } as unknown as TimeSeriesResponse
}
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index)

function read(
  layer: AnimatedRasterLayerOptions,
  response: TimeSeriesResponse,
  more?: Partial<PictureInfo>,
) {
  const query = getPointQuery(layer, point, info(more))!
  return readPointValue([response], query)
}

describe('the query for a point', () => {
  it('asks one time, at the place in the metres of the map', () => {
    const { filter, kind } = getPointQuery(picture(5), point, info())!
    expect(kind).toBe('step')
    expect(filter).toMatchObject({
      layers: 'rain',
      startTime: '2026-12-26T05:00:00.000Z',
      endTime: '2026-12-26T05:00:00.000Z',
      elevation: undefined,
    })
    expect(filter.x).toBeCloseTo(556597, 0)
    const [west, south, east, north] = filter.bbox
    expect(west).toBeLessThan(filter.x)
    expect(east).toBeGreaterThan(filter.x)
    expect(south).toBeLessThan(filter.y)
    expect(north).toBeGreaterThan(filter.y)
  })

  it('has the member, the run and the elevation of the picture', () => {
    const layer = picture(5, {
      elevation: -3,
      taskRunId: 'run-1',
      ensembleSelection: { ensembleId: 'spread', ensembleMemberId: '7' },
    })
    expect(
      getPointQuery(layer, point, info({ hasElevation: true }))!.filter,
    ).toMatchObject({
      elevation: -3,
      taskRunId: 'run-1',
      ensembleId: 'spread',
      ensembleMemberId: '7',
    })
  })

  it('takes the step before a time in between, and none after the end', () => {
    expect(getPointQuery(picture(5.4), point, info())!.time).toEqual(at(5))
    expect(getPointQuery(picture(48.5), point, info())).toBeUndefined()
    expect(getPointQuery(picture(-1), point, info())).toBeUndefined()
  })

  it('has the period of an accumulation, and only of that', () => {
    const day = picture(30, { aggregationLabel: '1 day' })
    expect(getPointQuery(day, point, info())).toMatchObject({
      kind: 'sum',
      start: at(6),
      time: at(30),
    })
    expect(
      getPointQuery(day, point, info({ aggregationType: 'Average' }))!.kind,
    ).toBe('stepOnly')

    // Of a length that is not the same everywhere
    for (const aggregationLabel of ['1 month', '2 years']) {
      const calendar = picture(30, { aggregationLabel })
      expect(getPointQuery(calendar, point, info())!.kind).toBe('stepOnly')
    }

    const toDisplayTime = picture(5, { aggregationLabel: 'to Display Time' })
    expect(getPointQuery(toDisplayTime, point, info())).toMatchObject({
      kind: 'sum',
      isFromRun: true,
      start: at(0),
    })
    // Without a run nobody knows where it starts
    expect(
      getPointQuery(toDisplayTime, point, info({ runStart: undefined }))!.kind,
    ).toBe('stepOnly')
  })
})

describe('the value at a point', () => {
  const day = (hour: number) => picture(hour, { aggregationLabel: '1 day' })

  it('is that of the step, with its unit', () => {
    expect(read(picture(5), answer({ hours: [5] }))).toEqual({
      status: 'value',
      kind: 'step',
      unit: 'mm',
      value: 0.1,
    })
  })

  it.each(['-999.0', '-999', 'NaN', ''])('is none for %j', (missing) => {
    const response = answer({ hours: [5], value: () => missing })
    expect(read(picture(5), response)).toEqual({ status: 'none' })
  })

  it('is none without a series, or at another time', () => {
    expect(read(picture(5), { version: '' })).toEqual({ status: 'none' })
    expect(read(picture(5), answer({ hours: [6] }))).toEqual({ status: 'none' })
  })

  it('adds up the steps after the start, up to the time', () => {
    // FEWS also sends the step at the start, which is of the period before
    const response = answer({ hours: range(6, 30), value: () => '1' })
    expect(read(day(30), response)).toMatchObject({
      kind: 'sum',
      value: 24,
      steps: { found: 24, expected: 24 },
    })
  })

  it.each(['1.0', '-5.0', '5.5'])('reads the times in zone %s', (timeZone) => {
    const inZone = (hours: number[]) => ({
      // The clock of that zone is so far ahead
      ...answer({
        hours: hours.map((hour) => hour + Number(timeZone)),
        value: (hour) => String(hour - Number(timeZone)),
      }),
      timeZone,
    })
    expect(read(picture(10), inZone(range(8, 12)))).toMatchObject({ value: 10 })
    const sixHours = picture(10, { aggregationLabel: '6 hours' })
    // 5 + 6 + 7 + 8 + 9 + 10
    expect(read(sixHours, inZone(range(4, 10)))).toMatchObject({
      kind: 'sum',
      value: 45,
      steps: { found: 6, expected: 6 },
    })
  })

  it('counts the steps without a value, and those before the data', () => {
    const response = answer({
      hours: range(6, 30),
      value: (hour) => (hour < 13 ? '-999' : '1'),
    })
    expect(read(day(30), response)).toMatchObject({
      value: 18,
      steps: { found: 18, expected: 24 },
    })
    expect(read(day(10), answer({ hours: range(1, 10) }))).toMatchObject({
      steps: { found: 10, expected: 24 },
    })
  })

  it('adds nothing up when the steps are not regular', () => {
    const response = answer({ hours: range(1, 24), step: null })
    expect(read(day(24), response)).toMatchObject({
      kind: 'stepOnly',
      value: 0.1,
    })
  })

  it('is no sum when a step is longer than the period', () => {
    const hour = picture(6, { aggregationLabel: '1 hour' })
    const times = [0, 3, 6, 9].map(at)
    const response = answer({ hours: [6], step: 3 })
    expect(read(hour, response, { times })).toMatchObject({
      kind: 'stepOnly',
      value: 0.1,
    })
  })

  it.each([
    'mm/h',
    'm3/s',
    'mm/15 min',
    'mm/uur',
    'mm/dag',
    'mm per uur',
    'mm h-1',
    'mm.h^-1',
    'mm h⁻¹',
    'kg/m2/s',
    'kg/m2 s',
    'kg/(m2 s)',
    'kg m-2 s-1',
    'kg m⁻² s⁻¹',
    'l/s',
    'mm/m',
    'W/m2',
    'W/m²',
    'W m-2',
    'W m⁻²',
    'kW/m2',
    'MW/m2',
    'Watt/m2',
    'cumecs',
    'cms',
    'cfs',
  ])('does not add up a rate in %s', (units) => {
    const response = answer({ hours: range(6, 30), units })
    expect(read(day(30), response)).toMatchObject({
      kind: 'stepOnly',
      unit: units,
    })
  })

  it.each([
    'mm',
    'm3',
    'percent',
    'mm-eq',
    'kg/m2',
    'kg/m²',
    'kg/m^2',
    'g/m3',
    'g/m³',
    'm3/km2',
    'm3/ha',
    'mg/l',
    'mg/L',
    'kg per m2',
    'kg m-2',
    'kg m^-2',
    'kg m⁻²',
    'mg l-1',
    'Wh/m2',
    'kWh/m2',
    'W h/m2',
    'W h m-2',
    'J/m2',
    'MJ m-2',
    'cm',
  ])('adds up %s', (units) => {
    const response = answer({ hours: range(7, 30), units })
    expect(read(day(30), response)).toMatchObject({ kind: 'sum' })
  })

  it('takes the member of the map, and no guess of several series', () => {
    const member = (id: string, value: string) => {
      const { timeSeries } = answer({ hours: [5], value: () => value })
      return {
        ...timeSeries![0],
        header: { ...timeSeries![0].header!, ensembleMemberId: id },
      }
    }
    const response = {
      version: '',
      timeSeries: [member('1', '1'), member('2', '2')],
    } as TimeSeriesResponse
    const layer = picture(5, {
      ensembleSelection: { ensembleId: 'spread', ensembleMemberId: '2' },
    })
    expect(read(layer, response)).toMatchObject({ value: 2 })
    expect(read(picture(5), response)).toEqual({ status: 'several' })
  })

  describe('of several series', () => {
    /** All in one answer, as FEWS does for a hindcast and a forecast */
    const together = (...answers: TimeSeriesResponse[]) =>
      ({
        timeSeries: answers.flatMap(({ timeSeries }) => timeSeries),
      }) as TimeSeriesResponse
    const hours = range(0, 48)
    const hindcast = (last: number, value = '1') =>
      answer({ hours, value: (hour) => (hour <= last ? value : '-999.0') })
    const forecast = (first: number, value = '1') =>
      answer({ hours, value: (hour) => (hour >= first ? value : '-999.0') })

    it('is that of the series with a value', () => {
      const response = together(hindcast(9, '1'), forecast(10, '2'))
      expect(read(picture(9), response)).toMatchObject({ value: 1 })
      expect(read(picture(10), response)).toMatchObject({ value: 2 })
    })

    it('is the same at a time that both have', () => {
      const response = together(forecast(10), hindcast(10))
      expect(read(picture(10), response)).toMatchObject({ value: 1 })
    })

    it('is no guess when they contradict each other', () => {
      const response = together(hindcast(10, '1'), forecast(10, '2'))
      expect(read(picture(10), response)).toEqual({ status: 'several' })
      expect(read(picture(11), response)).toMatchObject({ value: 2 })
    })

    it('is none when all are without a value', () => {
      const response = together(hindcast(5), forecast(10))
      expect(read(picture(7), response)).toEqual({ status: 'none' })
    })

    it('adds up the steps of both, each time once', () => {
      const response = together(hindcast(12), forecast(12))
      expect(read(day(30), response)).toMatchObject({
        value: 24,
        steps: { found: 24, expected: 24 },
      })
    })

    it('adds nothing up with a contradiction in the period', () => {
      const response = together(hindcast(12, '1'), forecast(12, '2'))
      expect(read(day(30), response)).toEqual({ status: 'several' })
      // The step at the start of the period is not in the sum
      expect(read(day(36), response)).toMatchObject({ value: 48 })
    })

    /** The forecast with another header, and without a value before it */
    const other = (
      header: Record<string, unknown>,
      { first = 10, value = '1' } = {},
    ) => {
      const { timeSeries } = forecast(first, value)
      return {
        timeSeries: timeSeries!.map((series) => ({
          ...series,
          header: { ...series.header, ...header },
        })),
      } as unknown as TimeSeriesResponse
    }

    it.each([
      { units: 'm/s' },
      { parameterId: 'other' },
      { qualifierId: ['P90'] },
      { ensembleMemberId: '2' },
      { timeStep: { unit: 'second', multiplier: '1800' } },
    ])('is no guess for a series with %j', (header) => {
      const response = together(hindcast(9), other(header))
      expect(read(picture(5), response)).toEqual({ status: 'several' })
      expect(read(day(30), response)).toEqual({ status: 'several' })
    })

    it('takes the quantity in the unit of the colours', () => {
      const speed = (header: Record<string, unknown>) =>
        other({ units: 'm/s', parameterId: 'speed', ...header }, { value: '2' })
      const direction = other(
        { units: 'degrees', parameterId: 'direction' },
        { value: '90' },
      )
      const response = together(direction, speed({}))
      const query = getPointQuery(picture(12), point, info())!
      expect(readPointValue([response], query, 'm/s')).toMatchObject({
        value: 2,
        unit: 'm/s',
      })
      // Without the unit of the colours, or one of no series, no guess
      expect(readPointValue([response], query)).toEqual({ status: 'several' })
      expect(readPointValue([response], query, 'cm')).toEqual({
        status: 'several',
      })
      // Nor between two quantities in that unit
      const two = together(response, speed({ parameterId: 'gust' }))
      expect(readPointValue([two], query, 'm/s')).toEqual({ status: 'several' })
    })

    it('knows the missing value of each series', () => {
      const late = answer({
        hours,
        value: (hour) => (hour >= 10 ? '2' : '-9999'),
      })
      late.timeSeries![0].header!.missVal = '-9999'
      const response = together(hindcast(9), late)
      expect(read(picture(9), response)).toMatchObject({ value: 1 })
      expect(read(picture(10), response)).toMatchObject({ value: 2 })
    })

    it('takes a series without a member along with the member asked for', () => {
      const layer = picture(12, {
        ensembleSelection: { ensembleId: 'spread', ensembleMemberId: '2' },
      })
      const response = together(hindcast(9), other({ ensembleMemberId: '2' }))
      expect(read(layer, response)).toMatchObject({ value: 1 })
    })

    it('counts no period twice when the steps are at other moments', () => {
      const halfPast = (last: number) =>
        answer({ hours: range(0, last).map((hour) => hour + 0.5) })
      const full = together(hindcast(48), halfPast(48))
      expect(read(day(30), full)).toEqual({ status: 'several' })
      const partly = together(hindcast(12), halfPast(18))
      expect(read(day(30), partly)).toEqual({ status: 'several' })
    })
  })
})

describe('formatPointValue', () => {
  it.each([
    [0, '0'],
    [-0, '0'],
    [12.345678, '12.35'],
    [215, '215'],
    [0.30000000000000004, '0.3'],
    [0.00421, '0.00421'],
    [-0.0049, '-0.0049'],
  ])('writes %d as %s', (value, text) => {
    expect(formatPointValue(value)).toBe(text)
  })
})
