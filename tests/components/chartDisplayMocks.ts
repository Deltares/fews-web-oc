import type { Page } from '@playwright/test'

/** The story of a chart with the values of its requests from the webservice */
export const story = 'charts/v5/ChartLegendV5/DisplayLegend'
export const HOUR = 3_600_000
export const START = Date.UTC(2026, 11, 20)
export const END = Date.UTC(2026, 11, 27)

export interface TestSeries {
  name: string
  unit?: string
  /** In hours after the start of the period */
  from?: number
  to?: number
  step?: number
  /** The hours of the values, instead of a fixed step */
  hours?: number[]
  lineStyle?: string
  /** The hours with a missing value */
  missing?: number[]
  empty?: boolean
  scale?: number
  members?: number
  /** The title of the right axis, for a series on it */
  rightAxis?: string
}

const colors = ['#1e88e5', '#b71c1c', '#2e7d32', '#8e63b5', '#ef6c00']

/** A display configuration, and the answers of the webservice for it */
export async function display(
  page: Page,
  series: TestSeries[],
  axisLabel = 'Water level',
) {
  await page.route('**/story-fews/**', (route) => {
    const key = new URL(route.request().url()).searchParams.get('locationIds')!
    const index = Number(key.slice(1))
    const item = series[index]
    const { from = 0, to = 168, step = 1, scale = 1, members } = item
    const at = (time: number) => {
      const [date, rest] = new Date(time).toISOString().split('T')
      return { date, time: rest.slice(0, 8) }
    }
    const events = (shift: number) =>
      item.empty
        ? []
        : (
            item.hours ??
            Array.from(
              { length: Math.floor((to - from) / step) + 1 },
              (_, n) => from + n * step,
            )
          ).map((hour) => {
            const value = Math.sin((hour + index * 5) / 9) + index * 0.1 + shift
            return {
              ...at(START + hour * HOUR),
              value: item.missing?.includes(hour)
                ? '-999'
                : (value * scale).toFixed(3),
              flag: '0',
            }
          })
    return route.fulfill({
      json: {
        timeSeries: Array.from({ length: members ?? 1 }, (_, member) => ({
          header: {
            stationName: key,
            parameterId: 'H',
            moduleInstanceId: 'module',
            units: item.unit ?? 'm',
            missVal: '-999',
            startDate: at(START),
            endDate: at(END),
            ...(members && {
              ensembleId: 'made-up',
              ensembleMemberIndex: `${member}`,
            }),
          },
          events: events(member * 0.1),
        })),
      },
    })
  })
  return series.map(({ name, lineStyle, rightAxis }, index) => ({
    request: `s${index}`,
    legend: name,
    type: 'line',
    lineStyle: lineStyle ?? 'solid',
    color: colors[index % colors.length],
    visibleInLegend: true,
    visibleInPlot: true,
    visibleInTable: true,
    yAxis: rightAxis
      ? { axisPosition: 'right', axisLabel: rightAxis }
      : { axisPosition: 'left', axisLabel },
  }))
}
