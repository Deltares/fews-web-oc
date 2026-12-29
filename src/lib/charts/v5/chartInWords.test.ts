import type { TimeSeriesDisplaySubplotItem } from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import { createI18n } from 'vue-i18n'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import type { Series } from '@/lib/timeseries/timeSeries'
import { displayDateFormats } from '@/lib/date/formats'
import de from '@/locales/de.json'
import en from '@/locales/en.json'
import { getChartInWords } from './chartInWords'
import { getChartSummary, getTrend } from './chartSummary'
import { formatHours } from './formatHours'
import type { LegendItem } from './legend'
import type { LoadState } from './levelReport'
import { getThresholdLevels } from './thresholds'

const HOUR = 3_600_000
/** T0 of the current run; all hours in the tests are after this one */
const T0 = Date.UTC(2026, 11, 29, 12)
const at = (hour: number) => new Date(T0 + hour * HOUR)

const level = (label: string, value: number) => ({ label, value })
const HIGH = level('High', 4)
const HIGHER = level('Higher', 5)
const LOW = level('Low water', 0.5)

type Values = (number | null)[] | ((hour: number) => number | null)

interface TestSeries {
  name?: string
  unit?: string
  /** From this hour */
  from?: number
  /** Up to and including this hour, with a function */
  to?: number
  values?: Values
  /** Hours between two values, and in the header */
  step?: number
  headerStep?: number
  flag?: string
  levels?: ReturnType<typeof level>[]
  /** The number of the run */
  run?: number
  hidden?: boolean
  state?: LoadState
  members?: number
  type?: string
  valueType?: string
  parameter?: string
}

interface TestChart {
  /** The hours of the period of the values, and those in view */
  loaded?: [number, number]
  view?: [number, number]
  now?: number
  runs?: DisplayRun[]
  hiddenLevels?: string[]
  locale?: 'en-GB' | 'de'
  hasTable?: boolean
  digits?: number
}

const toRun = (index: number, run: Partial<DisplayRun> = {}): DisplayRun => ({
  key: `run-${index}`,
  taskRunId: `run-${index}`,
  index,
  name: 'Example model',
  t0: at(-12 * (index - 1)),
  isCurrent: index === 1,
  ...run,
})

const toPeriod = (hours: [number, number]): [Date, Date] => [
  at(hours[0]),
  at(hours[1]),
]

function toSeries(options: TestSeries): Series {
  const { from = 0, to = 72, step = 1, values = (hour) => hour } = options
  const list =
    typeof values === 'function'
      ? Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) =>
          values(from + index * step),
        )
      : values
  return {
    header: {
      unit: options.unit ?? 'm3/s',
      parameter: options.parameter,
      valueType: options.valueType ?? 'instantaneous',
      timeStep: {
        unit: 'second',
        multiplier: `${3600 * (options.headerStep ?? step)}`,
      },
    },
    data: list.map((y, index) => ({
      x: at(from + index * step),
      y,
      flag: options.flag ?? '0',
    })),
    clone() {
      return { ...this }
    },
  } as unknown as Series
}

function describeChart(items: TestSeries[], chart: TestChart = {}): string {
  const { loaded = [-24, 72], locale = 'en-GB', runs, digits = 1 } = chart
  const config = timeSeriesDisplayToChartConfig({
    items: items.map((item, index) => ({
      request: `s${index}`,
      legend: item.name ?? `Q${item.run ? ` [${item.run}]` : ''}`,
      type: 'line',
      lineStyle: item.type ?? 'solid',
      yAxis: { axisPosition: 'left' },
      visibleInLegend: true,
      visibleInPlot: true,
      visibleInTable: true,
      thresholds: item.levels,
      ...(item.run ? { taskRunId: `run-${item.run}` } : {}),
    })) as TimeSeriesDisplaySubplotItem[],
  })
  const resources: Record<string, Series> = {}
  for (const [index, item] of items.entries()) {
    if (item.state === 'failed' || item.state === 'loading') continue
    const series = toSeries(item)
    if (!item.members) resources[`s${index}`] = series
    for (let member = 0; member < (item.members ?? 0); member++)
      resources[`s${index}[${member}]`] = {
        ...series,
        ensemble: { requestKey: `s${index}`, memberId: `${member}` },
      } as Series
  }
  const levels = getThresholdLevels(config, resources)
  const legendItems = [
    ...items.map(({ hidden = false }, index) => ({
      hidden,
      markIds: [
        `${index}:${config.series[index].id}`,
        `${index}:${config.series[index].id}:0`,
      ],
    })),
    {
      markIds: [],
      levels: levels.map(({ id, name, value }) => ({
        id,
        name,
        value: `${value} m3/s`,
        lineIds: [id],
        hidden: chart.hiddenLevels?.includes(name) ?? false,
      })),
    },
  ] as unknown as LegendItem[]
  const summary = getChartSummary({
    config,
    resources,
    levels,
    legendItems,
    getLoadState: (key) => items[Number(key.slice(1))].state ?? 'loaded',
    loadedPeriod: toPeriod(loaded),
    view: chart.view && toPeriod(chart.view),
    now: chart.now === undefined ? undefined : at(chart.now).getTime(),
    runs,
    getDigits: () => digits,
  })

  const { t, n } = createI18n({
    legacy: false,
    locale,
    messages: { 'en-GB': en, de },
    missing: (_locale, key) => {
      throw new Error(`No text for ${key}`)
    },
  }).global
  const formatTime = (time: number | Date) =>
    new Intl.DateTimeFormat(locale, {
      ...displayDateFormats.shortDateTime,
      timeZone: 'UTC',
    }).format(time)
  return getChartInWords(summary, {
    t,
    formatTime,
    formatT0: formatTime,
    formatDuration: (duration) => formatHours(duration, n),
    tableView: chart.hasTable ? t('charts.displayType.table') : undefined,
  })
}

/** Without the sentence about the period, which is always the last one */
const inWords = (items: TestSeries[], chart?: TestChart) =>
  describeChart(items, chart).replace(/ Period in view: .*$/, '')

const rising = (hour: number) => 0.2 + (5.5 * Math.max(0, hour)) / 72
/** Highest at hour 24, back at the end */
const peak = (height: number) => (hour: number) =>
  Math.max(0.2, height - Math.abs(hour - 24) * 0.1)

describe('a chart in words', () => {
  it('has the run, the value now, the highest value and the end', () => {
    const chart = { runs: [toRun(1)], now: 0, hasTable: true }
    const items = [
      {
        run: 1,
        name: 'Q',
        from: 0,
        values: rising,
        levels: [level('High', 8)],
      },
    ]
    expect(describeChart(items, chart)).toBe(
      'Q [m3/s], Example model, T0 29 Dec, 12:00, current. ' +
        'Forecast: 0.2 now, highest 5.7 on 1 Jan, 12:00, still rising at the end. ' +
        'No level crossed. ' +
        'Period in view: 28 Dec, 12:00 to 1 Jan, 12:00. ' +
        'All values are in the view “Table”.',
    )
    expect(describeChart(items, { ...chart, locale: 'de' })).toBe(
      'Q [m3/s], Example model, T0 29. Dez., 12:00, aktuell. ' +
        'Vorhersage: jetzt 0.2, Höchstwert 5.7 am 1. Jan., 12:00, am Ende noch steigend. ' +
        'Kein Schwellenwert über- oder unterschritten. ' +
        'Sichtbarer Zeitraum: 28. Dez., 12:00 bis 1. Jan., 12:00. ' +
        'Alle Werte stehen in der Ansicht „Tabelle“.',
    )
  })

  it('has no word about levels without any', () => {
    expect(describeChart([{ values: rising }])).not.toMatch(/level/i)
  })

  it('has no T0 without a run', () => {
    expect(inWords([{ from: -24, values: rising }])).toBe(
      'Q [m3/s]. Values: highest 5.7 on 1 Jan, 12:00, still rising at the end.',
    )
  })

  it('has no unit when there is none, or when it is in the name', () => {
    expect(inWords([{ unit: '-', values: rising }])).toMatch(/^Q\. /)
    expect(inWords([{ name: 'Q (m3/s)', values: rising }])).toMatch(
      /^Q \(m3\/s\)\. /,
    )
  })

  it('has the values from T0 on, and an earlier one that is higher', () => {
    const values = (hour: number) => (hour === -6 ? 7 : rising(hour))
    expect(
      inWords([{ run: 1, from: -24, values }], { runs: [toRun(1)] }),
    ).toContain(
      'Forecast: highest 5.7 on 1 Jan, 12:00, still rising at the end, higher before that: 7.0 on 29 Dec, 06:00.',
    )
  })

  it('has only what is before T0 of a hindcast or a period before T0', () => {
    const hindcast = [{ run: 1, from: -24, to: 0, values: () => 2 }]
    const runs = [toRun(1)]
    expect(inWords(hindcast, { runs, now: 2 })).toBe(
      'Q [1] [m3/s], Example model, T0 29 Dec, 12:00, current. Only until T0: always 2.0.',
    )
    expect(
      inWords([{ run: 1, from: -24, values: () => 2 }], {
        runs,
        view: [-24, -12],
      }),
    ).toContain('Before T0: always 2.0.')
  })

  it('has no value of now for a period that is over or still to come', () => {
    const items = [{ from: -24, values: peak(3) }]
    expect(inWords(items, { now: 100 })).not.toMatch(/now|last value/)
    expect(inWords(items, { now: -100 })).not.toMatch(/now|last value/)
    expect(inWords(items, { now: 24.4 })).toContain('3.0 now')
    expect(inWords(items, { now: 24.6 })).toContain('2.9 now')
  })

  it('has the last value of measurements that stop before now', () => {
    expect(
      inWords([{ from: -24, to: -6, values: (hour) => 3 - (hour % 4) / 10 }], {
        now: 0,
      }),
    ).toMatch(/^Q \[m3\/s\]\. Values: last value 3\.2 on 29 Dec, 06:00, /)
  })

  it('has no value of now that is missing', () => {
    const values = (hour: number) => (hour === 3 ? null : rising(hour))
    const text = inWords([{ from: -24, values }], { now: 3 })
    expect(text).not.toContain('now')
    expect(text).toContain('with gaps in the values')
  })

  it('has one value, and values that are all equal', () => {
    expect(inWords([{ values: [3.25], from: 6 }], { digits: 2 })).toBe(
      'Q [m3/s]. Values: only one value, 3.25 on 29 Dec, 18:00.',
    )
    // No difference that can be seen
    expect(inWords([{ from: -24, values: (hour) => 3 + hour / 10_000 }])).toBe(
      'Q [m3/s]. Values: always 3.0.',
    )
    expect(inWords([{ from: -24, values: () => 3 }])).toBe(
      'Q [m3/s]. Values: always 3.0.',
    )
  })

  it('says where there are no values', () => {
    expect(inWords([{ from: -10, to: 20, values: peak(3) }])).toContain(
      'no values before 29 Dec, 02:00, no values after 30 Dec, 08:00',
    )
    // Not before the T0 of a forecast, and not for less than a time step
    expect(
      inWords([{ run: 1, from: 0, to: 71, values: peak(3) }], {
        runs: [toRun(1)],
      }),
    ).not.toContain('no values')
  })

  it('says why a series is not described', () => {
    expect(inWords([{ state: 'failed' }])).toBe(
      // The unit comes with the values
      'Q: could not be loaded.',
    )
    expect(inWords([{ values: [] }])).toBe('Q [m3/s]: no values.')
    expect(inWords([{ flag: '6' }])).toBe('Q [m3/s]: only unreliable values.')
    expect(inWords([{ members: 3 }])).toBe(
      'Q [m3/s]: an ensemble, not described here.',
    )
  })

  it('does not give the last value twice', () => {
    // Its last value was before now, and is the highest one
    expect(
      inWords([{ from: -24, to: -2, values: (hour) => hour + 30 }], { now: 0 }),
    ).toBe(
      'Q [m3/s]. Values: highest 28.0 on 29 Dec, 10:00, ' +
        'still rising at its last value, no values after 29 Dec, 10:00.',
    )
  })

  it('says nothing about values while some are loading', () => {
    expect(
      describeChart([{ levels: [HIGH] }, { state: 'loading', levels: [HIGH] }]),
    ).toBe('Loading…')
    // Hidden, so it is not in the text later either
    expect(
      describeChart([{}, { state: 'loading', hidden: true }]),
    ).not.toContain('Loading')
  })

  it('is about the period in view', () => {
    const items = [{ from: -24, values: peak(4.4), levels: [HIGH] }]
    const text = describeChart(items, { view: [30, 48] })
    expect(text).toContain('highest 3.8 on 30 Dec, 18:00')
    expect(text).toContain('No level crossed.')
    expect(text).toContain('Period in view: 30 Dec, 18:00 to 31 Dec, 12:00.')
    expect(describeChart(items, { view: [30, 100] })).toBe(
      'Not all values of the period in view are loaded.',
    )
  })

  it('has no highest value for a direction', () => {
    const values = (hour: number) => (350 + hour) % 360
    for (const item of [
      { unit: 'deg' },
      { unit: '°' },
      { name: 'Wind direction', unit: 'rad' },
      { parameter: 'Wind.direction', unit: '' },
    ]) {
      const text = inWords([{ ...item, from: -24, values }], { now: 0 })
      expect(text).toContain('Values: 350.0 now.')
    }
    expect(
      inWords([{ unit: 'deg C', from: -24, values }], { now: 0 }),
    ).toContain('highest')
  })

  it('has the total of an accumulation only', () => {
    const rain = { name: 'Rain', unit: 'mm', from: -24, type: 'bar' }
    const values = (hour: number) => (hour >= 5 && hour < 8 ? hour : 0)
    expect(
      inWords([{ ...rain, values, valueType: 'accumulative' }], { now: 6 }),
    ).toBe(
      'Rain [mm]. Values: total 18.0, highest time step 7.0 on 29 Dec, 19:00.',
    )
    const missing = (hour: number) => (hour === 6 ? null : values(hour))
    expect(
      inWords([{ ...rain, values: missing, valueType: 'accumulative' }]),
    ).not.toContain('total')
    expect(
      inWords([{ ...rain, unit: 'mm/h', values, valueType: 'accumulative' }]),
    ).not.toContain('total')
  })

  it('does not count the amount before T0', () => {
    expect(
      inWords(
        [
          {
            run: 1,
            name: 'Rain',
            unit: 'mm',
            values: [9, 1, 2, 3],
            valueType: 'accumulative',
          },
        ],
        { runs: [toRun(1)], loaded: [0, 3] },
      ),
    ).toContain(
      'Forecast: total 6.0, highest time step 3.0 on 29 Dec, 15:00, higher before that: 9.0 on 29 Dec, 12:00.',
    )
  })

  it('does not take values for exact when time steps are left out', () => {
    const text = inWords([
      { from: -24, step: 6, headerStep: 1, values: peak(3), levels: [HIGH] },
    ])
    expect(text).toContain('highest about 3.0, around 30 Dec, 12:00.')
    expect(text).toContain('but some values are missing.')
    expect(text).toContain(
      'times can be up to 5 hrs off, and short peaks can be missing.',
    )
  })
})

describe('levels in words', () => {
  const crossing = { from: -24, values: peak(5.5) }

  it('has the highest level that is crossed', () => {
    const text = inWords([{ ...crossing, levels: [HIGH, HIGHER] }])
    expect(text).toMatch(
      /Above Higher \(5 m3\/s\) from 30 Dec, 08:00 until 30 Dec, 16:00\.$/,
    )
    expect(text).not.toContain('High (')
  })

  it('goes on until the end, or until the last value', () => {
    const item = { from: -24, values: rising, levels: [HIGH] }
    expect(inWords([item])).toMatch(/from 31 Dec, 14:00 until the end\.$/)
    expect(inWords([{ ...item, to: 60 }])).toMatch(
      /from 31 Dec, 14:00 until its last value, 1 Jan, 00:00\.$/,
    )
  })

  it('has a level that is crossed more than once', () => {
    const values = (hour: number) => (hour % 24 < 3 && hour >= 0 ? 4.5 : 1)
    expect(inWords([{ from: -24, to: 71, values, levels: [HIGH] }])).toContain(
      'Above High (4 m3/s) more than once, first from 29 Dec, 12:00 until 29 Dec, 14:00.',
    )
    expect(inWords([{ from: -24, values, levels: [HIGH] }])).toContain(
      'until 29 Dec, 14:00, and also at its last value.',
    )
  })

  it('is below a low level, not above it', () => {
    const values = (hour: number) => (hour >= 10 && hour <= 20 ? 0.3 : 2)
    const text = inWords([{ from: -24, values, levels: [LOW, HIGH] }])
    expect(text).toMatch(
      /Below Low water \(0\.5 m3\/s\) from 29 Dec, 22:00 until 30 Dec, 08:00\.$/,
    )
    expect(text).not.toContain('Above')
    expect(text).not.toContain('No level')
  })

  it('does not call it a crossing when all values are above', () => {
    expect(
      inWords([{ from: -24, values: () => 2, levels: [LOW, HIGH] }]),
    ).toMatch(/always 2\.0\. All values are above Low water \(0\.5 m3\/s\)\.$/)
  })

  it('says of which values it is when no level is crossed', () => {
    const calm = { from: -24, values: peak(3), levels: [HIGH] }
    const withGap = (hour: number) => (hour === 6 ? null : 2)
    expect(inWords([calm])).toMatch(/No level crossed\.$/)
    expect(inWords([calm, { state: 'failed', levels: [HIGH] }])).toMatch(
      /but some values are missing\.$/,
    )
    expect(inWords([{ ...calm, values: withGap }])).toMatch(
      /but some values are missing\.$/,
    )
    expect(inWords([{ ...calm, to: 40 }])).toMatch(
      /but some values are missing\.$/,
    )
    expect(inWords([calm, { ...calm, members: 3 }])).toMatch(
      /The compared series cross none of the levels shown\. 1 series is not compared with a level\.$/,
    )
    expect(inWords([calm, { ...calm, hidden: true }])).toMatch(
      /The series shown cross none of the levels shown\.$/,
    )
    expect(inWords([{ ...calm, values: peak(4) }])).toMatch(
      /reach a level, but cross none of the levels shown\.$/,
    )
  })

  it('does not say that a series without levels crosses none', () => {
    const hindcast = { run: 1, name: 'Before', from: -24, to: 0 }
    const forecast = { run: 1, name: 'After', values: peak(6) }
    const text = inWords(
      [{ ...hindcast, values: () => 1, levels: [HIGH] }, forecast],
      { runs: [toRun(1)] },
    )
    expect(text).toMatch(
      /The compared series cross none of the levels shown\. 1 series is not compared with a level\.$/,
    )
    expect(
      inWords([
        { ...crossing, levels: [HIGH] },
        { from: -24, values: peak(6) },
      ]),
    ).toMatch(
      /until 31 Dec, 02:00\..* 1 series is not compared with a level\.$/,
    )
  })

  it('only has the levels that are shown', () => {
    const item = { from: -24, values: peak(4.5), levels: [HIGH, HIGHER] }
    expect(inWords([item], { hiddenLevels: ['High'] })).toMatch(
      /The series shown cross none of the levels shown\.$/,
    )
    expect(inWords([item], { hiddenLevels: ['High', 'Higher'] })).not.toMatch(
      /level/i,
    )
  })
})

describe('several series in words', () => {
  it('has the current run first and the others in short', () => {
    const items = [
      { run: 2, from: -12, values: peak(4), levels: [HIGH] },
      { run: 1, from: 0, values: peak(3) },
    ]
    expect(inWords(items, { runs: [toRun(1), toRun(2)], now: 0 })).toBe(
      'Q [1] [m3/s], Example model, T0 29 Dec, 12:00, current. ' +
        'Forecast: 0.6 now, highest 3.0 on 30 Dec, 12:00, steady at the end. ' +
        'Q [2] [m3/s], T0 29 Dec, 00:00. ' +
        'Forecast from 29 Dec, 12:00: highest 4.0 on 30 Dec, 12:00. ' +
        'The compared values reach a level, but cross none of the levels shown. ' +
        '1 series is not compared with a level.',
    )
  })

  it('has the forecasts of other runs before what they have before T0', () => {
    const runs = [toRun(1), toRun(2), toRun(3)]
    const items = [1, 2, 3].flatMap((run) => {
      const t0 = -12 * (run - 1)
      return [
        { run, name: `H [${run}]`, from: -24, to: t0, values: () => 1 },
        { run, name: `F [${run}]`, from: t0, values: peak(4) },
      ]
    })
    const text = inWords(items, { runs })
    expect(text.match(/[HF] \[\d\][^.]*\./g)).toEqual([
      'F [1] [m3/s], Example model, T0 29 Dec, 12:00, current.',
      'H [1] [m3/s], T0 29 Dec, 12:00.',
      'F [2] [m3/s], T0 29 Dec, 00:00.',
      'F [3] [m3/s], T0 28 Dec, 12:00.',
    ])
    // The only run is named once
    expect(inWords(items.slice(0, 2), { runs })).toContain('. H [1] [m3/s]. ')
  })

  it('names a what-if run, and one that is not current', () => {
    const runs = [toRun(1, { isWhatIf: true, isCurrent: false })]
    expect(inWords([{ run: 1 }], { runs })).toContain(
      'Example model, What-if, T0 29 Dec, 12:00, not current.',
    )
  })

  it('has four series at most, those that cross a level first', () => {
    const items = Array.from({ length: 6 }, (_, index) => ({
      name: `Series ${index + 1}`,
      from: -24,
      values: peak(index === 4 ? 4.5 : 3),
      levels: [HIGH],
    }))
    const text = inWords(items)
    expect(text.match(/Series \d/g)).toEqual([
      'Series 5',
      'Series 1',
      'Series 2',
      'Series 3',
    ])
    expect(text).toMatch(/And 2 more series\.$/)
    expect(
      inWords(
        items.slice(0, 5).map((item) => ({ ...item, values: peak(4.5) })),
      ),
    ).toMatch(
      /And 1 more series\. 1 of these is above a level or crosses one\.$/,
    )
  })

  it('does not have a hidden series', () => {
    const items = [{ name: 'Shown' }, { name: 'Gone', hidden: true }]
    expect(inWords(items)).not.toMatch(/Gone|more/)
    expect(inWords([items[1]])).toBe('')
  })
})

describe('getTrend', () => {
  const trend = (values: Values, from = 0) =>
    getTrend(toSeries({ values, from }).data!)

  it('is rising when the last value is the highest one', () => {
    expect(trend([1, 3, 2, 4])).toBe('rising')
    expect(trend([1, 4, 2, 4])).toBe('atHighest')
  })

  it('looks at the last tenth of the time, and at four values at least', () => {
    expect(trend((hour) => 80 - hour)).toBe('falling')
    expect(trend((hour) => Math.abs(hour - 50) * (hour < 50 ? 2 : 1))).toBe(
      'rising',
    )
    expect(trend((hour) => (hour < 10 ? hour : 5))).toBe('steady')
    expect(trend(() => 3)).toBe('steady')
    expect(trend([5, 1, 9, 3])).toBeUndefined()
  })

  it('says nothing about an end that is not clear', () => {
    expect(trend((hour) => 10 * Math.sin(hour * 1.9))).toBeUndefined()
    // Down, but by less than can be seen
    expect(
      trend((hour) => (hour < 10 ? hour * 10 : 50 - hour * 0.3)),
    ).toBeUndefined()
    const isGap = (hour: number) => hour === 70
    expect(trend((hour) => (isGap(hour) ? null : 80 - hour))).toBeUndefined()
    expect(trend([])).toBeUndefined()
  })
})
