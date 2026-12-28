import type { TimeSeriesDisplaySubplotItem } from '@deltares/fews-pi-requests'
import { handleCache, type LegendEntry } from '@deltares/fews-web-oc-charts'
import { describe, expect, it } from 'vite-plus/test'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
import {
  createThresholdMarks,
  getThresholdAutoscale,
  getThresholdLegendItems,
  getThresholdLevels,
  type ThresholdLevel,
} from './thresholds'

type Item = Partial<TimeSeriesDisplaySubplotItem>

const level = (value: number, label = `Level ${value}`, color = '#ff0000') => ({
  value,
  label,
  color,
})

function getLevels(...items: Item[]) {
  return getLevelsWith({}, ...items)
}

function getLevelsWith(resources: Record<string, Series>, ...items: Item[]) {
  const config = timeSeriesDisplayToChartConfig({
    items: items.map((item, index) => ({
      request: `s${index}`,
      legend: `Series ${index}`,
      type: 'line',
      lineStyle: 'solid',
      yAxis: { axisPosition: 'left' },
      ...item,
    })) as TimeSeriesDisplaySubplotItem[],
  })
  return getThresholdLevels(config, resources)
}

const right = { axisPosition: 'right' } as const
const lines = (levels: ThresholdLevel[]) =>
  levels.map(({ scaleId, value }) => `${scaleId} ${value}`)

function getRange(
  levels: ThresholdLevel[],
  data: [number, number] | undefined,
  configured?: [number, number],
) {
  const policy = getThresholdAutoscale('y0', levels, configured, handleCache())
  return typeof policy === 'function'
    ? policy({ data, visible: data, defaultDomain: configured } as never)
    : policy
}

describe('getThresholdLevels', () => {
  it('has the unit of the series, as soon as one of them is loaded', () => {
    const resource = (unit?: string) => ({ header: { unit } }) as Series
    const unitsOf = (resources: Record<string, Series>) =>
      getLevelsWith(
        resources,
        { thresholds: [level(1)] },
        { thresholds: [level(1), level(2)] },
      ).map(({ unit }) => unit)
    expect(unitsOf({})).toEqual([undefined, undefined])
    expect(unitsOf({ s1: resource('m') })).toEqual(['m', 'm'])
    expect(unitsOf({ s0: resource('m') })).toEqual(['m', undefined])
    expect(unitsOf({ s0: resource('-'), s1: resource('m') })).toEqual(['', 'm'])
  })

  it('uses the axis of the series when none is configured', () => {
    expect(
      lines(
        getLevels(
          { thresholds: [level(1)] },
          { yAxis: right, thresholds: [level(2)] },
        ),
      ),
    ).toEqual(['y0 1', 'y1 2'])
  })

  it.each([
    ['left', ['y0 1']],
    ['right', ['y1 1']],
    ['both', ['y0 1', 'y1 1']],
    ['none', []],
  ] as const)('puts them on the axis: %s', (thresholdAxis, expected) => {
    const levels = getLevels({ thresholds: [level(1)], thresholdAxis }, {
      yAxis: right,
    } as Item)
    expect(lines(levels)).toEqual(expected)
  })

  it('uses the axis of the series when the chart has no such axis', () => {
    expect(
      lines(getLevels({ thresholds: [level(1)], thresholdAxis: 'right' })),
    ).toEqual(['y0 1'])
  })

  it('has a level of several series once per axis, with the first color', () => {
    const levels = getLevels(
      { thresholds: [level(1, 'High', '#111111'), level(2, 'High')] },
      { thresholds: [level(1, ' High ', '#222222'), level(1, 'Other')] },
      { yAxis: right, thresholds: [level(1, 'High')] },
    )
    expect(lines(levels)).toEqual(['y0 1', 'y0 2', 'y0 1', 'y1 1'])
    expect(levels[0].color).toBe('#111111')
    expect(new Set(levels.map(({ id }) => id)).size).toBe(4)
  })

  it('leaves out a threshold without a value', () => {
    expect(
      lines(
        getLevels({ thresholds: [{ label: 'Unknown' }, level(0)] } as Item),
      ),
    ).toEqual(['y0 0'])
  })

  it('scales with a level when one of the series asks that', () => {
    const levels = getLevels(
      { thresholds: [level(1)], thresholdAxisScaling: 'no thresholds' },
      { thresholds: [level(1)], thresholdAxisScaling: 'all thresholds' },
    )
    expect(levels.map(({ scaled }) => scaled)).toEqual([true])
  })
})

describe('getThresholdAutoscale', () => {
  const four = [level(3), level(4), level(5), level(6)]

  it('includes the first two, in the order of the configuration', () => {
    const levels = getLevels({
      thresholds: [level(4), level(3), level(6)],
      thresholdAxisScaling: 'two thresholds',
    })
    expect(getRange(levels, [1, 2])).toEqual([1, 4 + 3 * 0.05])
  })

  it('keeps the range of the data without thresholds to scale with', () => {
    const levels = getLevels({
      thresholds: four,
      thresholdAxisScaling: 'no thresholds',
    })
    expect(getRange(levels, [1, 2])).toEqual([1, 2])
  })

  it('leaves room beside a level at the edge only, and not below zero', () => {
    const levels = getLevels({ thresholds: [level(0), level(1)] })
    expect(getRange(levels, [0.2, 3])).toEqual([0, 3])
    expect(getRange(levels, [-1, 0.5])).toEqual([-1, 1.1])
  })

  it('has a range without data', () => {
    const levels = getLevels({ thresholds: [level(2), level(4)] })
    expect(getRange(levels, undefined)).toEqual([1.9, 4.1])
    expect(getRange(levels, undefined, [0, 10])).toEqual([0, 10])
    const unscaled = levels.map((item) => ({ ...item, scaled: false }))
    expect(getRange(unscaled, undefined)).toEqual([1.9, 4.1])
  })

  it('is the same function while the values are the same', () => {
    const handles = handleCache()
    const get = (levels: ThresholdLevel[]) =>
      getThresholdAutoscale('y0', levels, undefined, handles)
    const first = get(getLevels({ thresholds: four }))
    expect(get(getLevels({ thresholds: four }))).toBe(first)
    expect(get(getLevels({ thresholds: [level(3)] }))).not.toBe(first)
    expect(get([])).toBeUndefined()
  })
})

describe('createThresholdMarks', () => {
  const getTexts = (levels: ThresholdLevel[], hidden: string[] = []) =>
    createThresholdMarks(levels, new Set(hidden)).map(
      ({ text, textAnchor, textFlip }) => [text, textAnchor, textFlip],
    )

  it('has the name and value without the unit, at the configured side', () => {
    const levels = getLevels({
      thresholds: [
        { ...level(1.5, 'Low'), labelAlignment: 'left' },
        { ...level(2, 'High'), labelAlignment: 'right' },
        level(3, ''),
      ],
    })
    expect(getTexts(levels.map((item) => ({ ...item, unit: 'm' })))).toEqual([
      ['Low 1.5', 'start', true],
      ['High 2.0', 'end', true],
      ['3.0', 'end', true],
    ])
  })

  it('has the unit when there is more than one', () => {
    const [low, high] = getLevels({
      thresholds: [level(1.5, 'Low'), level(2, 'High')],
    })
    const levels = [
      { ...low, unit: 'm' },
      { ...high, unit: 'm³/s' },
    ]
    const texts = ['Low 1.5 m', 'High 2.0 m³/s']
    expect(getTexts(levels).map(([text]) => text)).toEqual(texts)
    // The texts do not change when one is hidden
    expect(getTexts(levels, [low.id])[1][0]).toBe(texts[1])
    const small = createThresholdMarks(levels, new Set(), {
      hasUnitRoom: false,
    })
    expect(small.map(({ text }) => text)).toEqual(['Low 1.5', 'High 2.0'])
  })

  it('does not count a unit that is not known', () => {
    const [low, high] = getLevels({
      thresholds: [level(3, 'Low'), level(4, 'High')],
    })
    const textsOf = (first?: string, second?: string) =>
      getTexts([
        { ...low, unit: first },
        { ...high, unit: second },
      ]).map(([text]) => text)
    expect(textsOf('m', undefined)).toEqual(['Low 3', 'High 4'])
    expect(textsOf()).toEqual(['Low 3', 'High 4'])
    // A series that has no unit
    expect(textsOf('m', '')).toEqual(['Low 3 m', 'High 4'])
  })

  it('has a colon after a name that ends in a digit', () => {
    const levels = getLevels({
      thresholds: [level(3, 'Level 1'), level(4, 'Warning (RP1)')],
    })
    expect(getTexts(levels).map(([text]) => text)).toEqual([
      'Level 1: 3',
      'Warning (RP1) 4',
    ])
  })

  it('is only at the side of its axis when there are two', () => {
    const thresholds = [{ ...level(1, 'A'), labelAlignment: 'left' as const }]
    const levels = getLevels(
      { thresholds, thresholdAxis: 'both' },
      { yAxis: right },
    )
    expect(getTexts(levels)).toEqual([
      ['A 1', 'start', false],
      ['A 1', 'end', false],
    ])
  })

  it('is not under a legend on the plot', () => {
    const levels = getLevels({
      thresholds: [{ ...level(1, 'A'), labelAlignment: 'right' }],
    })
    const [mark] = createThresholdMarks(levels, new Set(), {
      legendSide: 'right',
    })
    expect(mark).toMatchObject({ textAnchor: 'start', textFlip: false })
    // Beside its own axis when there are two
    const both = getLevels({ thresholds: [level(1)], thresholdAxis: 'both' }, {
      yAxis: right,
    } as Item)
    expect(
      createThresholdMarks(both, new Set(), { legendSide: 'right' }).map(
        ({ textAnchor }) => textAnchor,
      ),
    ).toEqual(['start', 'end'])
  })

  it('has the names of the visible levels with the same value', () => {
    const levels = getLevels({ thresholds: [level(1, 'A'), level(1, 'B')] })
    expect(getTexts(levels)[0][0]).toBe('A / B 1')
    expect(getTexts(levels, [levels[0].id])[1][0]).toBe('B 1')
  })
})

describe('getThresholdLegendItems', () => {
  function getItem(
    levels: ThresholdLevel[],
    hidden: string[] = [],
    outline?: string,
  ) {
    const marks = createThresholdMarks(levels, new Set(hidden))
    const children = marks.map(({ id }, index) => ({
      id,
      symbol: { type: 'rule', stroke: levels[index].color, outline },
      children: [],
    }))
    const entry = { id: 'group:weboc%3Athresholds', children, symbol: {} }
    const [item] = getThresholdLegendItems(
      [entry] as unknown as LegendEntry[],
      levels,
      {
        groups: new Map(),
        isHidden: (id) => hidden.includes(id),
        name: 'Thresholds',
      },
    )
    return item
  }

  it('lists the levels from high to low with the same decimals', () => {
    const item = getItem(
      getLevels({ thresholds: [level(1, 'A'), level(2.25)] }),
    )
    expect(item?.levels?.map(({ name, value }) => [name, value])).toEqual([
      ['Level 2.25', '2.25'],
      ['A', '1.00'],
    ])
    expect(item?.symbol.type).toBe('stack')
  })

  it('gives the other levels no zeros for one precise level', () => {
    const levels = getLevels({ thresholds: [level(180), level(250.9238)] })
    expect(getItem(levels)?.levels?.map(({ value }) => value)).toEqual([
      '250.9238',
      '180.00',
    ])
  })

  it('has no noise of a number of single precision', () => {
    const levels = getLevels({ thresholds: [level(152.09999), level(153.49)] })
    expect(getItem(levels)?.levels?.map(({ value }) => value)).toEqual([
      '153.49',
      '152.10',
    ])
  })

  it('shows the outline of a color that is hard to see', () => {
    const levels = getLevels({ thresholds: [level(1), level(2)] })
    const item = getItem(levels, [], '#880000')
    expect(item?.levels?.[0].symbol).toMatchObject({
      type: 'composite',
      parts: [{ stroke: '#880000' }, { stroke: '#ff0000' }],
    })
    expect(item?.symbol).toMatchObject({
      parts: [{ stroke: '#880000' }, { stroke: '#880000' }],
    })
  })

  it('lists a level on both axes once, for both lines', () => {
    const levels = getLevels(
      { thresholds: [level(1)], thresholdAxis: 'both' },
      { yAxis: right },
    )
    const item = getItem(levels, [levels[0].id])
    expect(item?.levels).toHaveLength(1)
    expect(item?.levels?.[0].lineIds).toEqual(levels.map(({ id }) => id))
    expect(item?.levels?.[0].hidden).toBe(false)
    expect(item?.symbol).toMatchObject({ type: 'line', stroke: '#ff0000' })
  })

  it('is hidden when all levels are', () => {
    const levels = getLevels({ thresholds: [level(1), level(2)] })
    expect(getItem(levels, [levels[0].id])?.hidden).toBe(false)
    expect(
      getItem(
        levels,
        levels.map(({ id }) => id),
      )?.hidden,
    ).toBe(true)
  })

  it('is absent without thresholds', () => {
    const options = { groups: new Map(), isHidden: () => false, name: 'x' }
    expect(getThresholdLegendItems([], [], options)).toEqual([])
  })
})
