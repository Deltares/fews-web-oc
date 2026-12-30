import type { Page } from '@playwright/test'

const HOUR = 3_600_000
/** The time of the page */
export const NOW = Date.parse('2026-12-29T22:10:00Z')
const DEFAULT_T0 = Date.parse('2026-12-29T11:00:00Z')

function piDate(time: number) {
  const iso = new Date(time).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) }
}

export interface ChartsMock {
  /** The names of the plots, of which the first is shown */
  plots?: string[]
  model?: string
  /** The number of charts in a plot */
  charts?: number
  /** The number of runs in a chart */
  runs?: number
  /** What the series are of, which is the title of a chart */
  quantity?: string
  /** Times the values of a chart, for wider labels on its axis */
  scales?: number[]
  /** The number of series of each chart, instead of a pair for each run */
  series?: number[]
  /** The share of the height of each chart */
  plotWeights?: (number | undefined)[]
  /** The charts without values, which are low */
  empty?: number[]
  /** The start of the current run */
  t0?: number
}

/** Answers what a display with time series asks, with made-up data */
export async function mockCharts(page: Page, options: ChartsMock = {}) {
  const getAnswer = createChartAnswers(options)
  await page.route('**/test-fews/**', async (route) => {
    const json = getAnswer(new URL(route.request().url())) ?? {}
    await route.fulfill({ json }).catch(() => undefined)
  })
}

/** The answer to a request of a display with time series, if it is one */
export function createChartAnswers(options: ChartsMock = {}) {
  const {
    plots = ['Upper basin', 'Lower basin'],
    model = 'Rivers',
    charts = 3,
    runs = 1,
    quantity = 'Discharge',
    scales = [],
    series = [],
    plotWeights = [],
    empty = [],
    t0: T0 = DEFAULT_T0,
  } = options
  const runIds = Array.from({ length: runs }, (_, index) => `run-${index + 1}`)

  const display = (title: string, index: number) => {
    const subplots = Array.from({ length: charts }, (_, chart) => {
      const count = series[chart] ?? 2 * runs
      return {
        items: Array.from({ length: count }, (_, item) => {
          const kind = item % 2 === 0 ? 'forecast' : 'hindcast'
          const run = Math.floor(item / 2)
          const number = count > 2 ? ` [${run + 1}]` : ''
          return {
            request: `${chart}.${kind}.${run}`,
            legend: `${quantity} ${chart + 1}${number} ${
              kind === 'forecast' ? 'Forecast' : 'Hindcast'
            }`,
            color: kind === 'forecast' ? '#4a7fd4' : '#9467bd',
            type: 'line',
            lineStyle: 'solid',
            visibleInLegend: true,
            visibleInPlot: true,
            visibleInTable: true,
            taskRunId: runIds[run % runIds.length],
            yAxis: { axisPosition: 'left', axisLabel: 'Discharge (m3/s)' },
            plotWeight: plotWeights[chart],
          }
        }),
      }
    })
    return {
      type: 'PI',
      requests: subplots.flatMap(({ items }) =>
        items.map(({ request }) => ({
          key: request,
          request: `rest/fewspiservice/v1/timeseries?timeSeriesIds=${request}`,
        })),
      ),
      config: {
        timeSeriesDisplay: {
          plotId: `plot-${index}`,
          title,
          index,
          period: {
            startDate: piDate(T0 - 72 * HOUR),
            endDate: piDate(T0 + 72 * HOUR),
          },
          subplots,
        },
      },
    }
  }

  function timeSeries(url: URL) {
    const [chart, kind, run] = url.searchParams.get('timeSeriesIds')!.split('.')
    const t0 = T0 - Number(run) * 12 * HOUR
    const start = kind === 'forecast' ? t0 : t0 - 72 * HOUR
    const length = empty.includes(Number(chart)) ? 0 : 73
    const events = Array.from({ length }, (_, hour) => ({
      ...piDate(start + hour * HOUR),
      value: (
        (scales[Number(chart)] ?? 1) *
        (3 + 2 * Math.sin(hour / 9 + Number(chart)))
      ).toFixed(2),
      flag: '0',
    }))
    return {
      version: '1.34',
      timeZone: '0.0',
      timeSeries: [
        {
          header: {
            type: 'instantaneous',
            moduleInstanceId: `Model_${kind}`,
            locationId: 'gauge',
            parameterId: 'Q',
            timeStep: { unit: 'hour' },
            startDate: piDate(start),
            endDate: piDate(start + 72 * HOUR),
            forecastDate: piDate(t0),
            missVal: '-999.0',
            stationName: 'Gauge',
            units: 'm3/s',
          },
          events,
        },
      ],
    }
  }

  return (url: URL): object | undefined => {
    const name = url.pathname.split('/').at(-1)!
    const answers: Record<string, () => object> = {
      actions: () => ({ results: plots.map(display), taskRunIds: runIds }),
      timeseries: () => timeSeries(url),
      taskruns: () => ({
        taskRuns: runIds.map((id, run) => ({
          id,
          forecast: true,
          current: run === 0,
          status: 'approved',
          workflowId: 'model',
          time0: new Date(T0 - run * 12 * HOUR).toISOString(),
          topologyAssociations: { layerIds: [] },
        })),
      }),
      workflows: () => ({ workflows: [{ id: 'model', name: model }] }),
      moduleruntimes: () => ({ moduleRunTimes: [] }),
    }
    return answers[name]?.()
  }
}
