import { expect, type Page } from '@playwright/test'

export const story = 'charts/v5/ChartLegendV5/DisplayLegend'
const HOUR = 3_600_000
const START = Date.UTC(2026, 11, 20)
export const PERIOD_HOURS = 168
/** A folder for images, to look at the result */
const shots = process.env.BAR_SHOTS

export interface RainSeries {
  name: string
  /** Undefined for a series without a run */
  run?: string
  color: string
  /** By hour after the start of the period; null is a missing value */
  values: Record<number, number | null>
}

const at = (hour: number) => {
  const iso = new Date(START + hour * HOUR).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) }
}

export async function display(
  page: Page,
  series: RainSeries[],
  inverted = false,
) {
  await page.route('**/story-fews/**', (route) => {
    const key = new URL(route.request().url()).searchParams.get('locationIds')!
    const { values } = series[Number(key.slice(1))]
    return route.fulfill({
      json: {
        timeSeries: [
          {
            header: {
              stationName: key,
              parameterId: 'P',
              moduleInstanceId: 'module',
              units: 'mm',
              missVal: '-999',
              startDate: at(0),
              endDate: at(PERIOD_HOURS),
            },
            events: Object.entries(values)
              .toSorted(([a], [b]) => Number(a) - Number(b))
              .map(([hour, value]) => ({
                ...at(Number(hour)),
                value: `${value ?? -999}`,
                flag: '0',
              })),
          },
        ],
      },
    })
  })
  return series.map(({ name, run, color }, index) => ({
    request: `s${index}`,
    legend: name,
    taskRunId: run,
    type: 'line',
    lineStyle: 'bar',
    color,
    inverted,
    visibleInLegend: true,
    visibleInPlot: true,
    visibleInTable: true,
    yAxis: { axisPosition: 'left', axisLabel: 'Rain' },
  }))
}

/** Each hour of the period, zero where nothing else is given */
export const hourly = (values: Record<number, number | null>) =>
  Object.fromEntries(
    Array.from({ length: PERIOD_HOURS + 1 }, (_, hour) => [
      hour,
      hour in values ? values[hour] : 0,
    ]),
  )

export const bars = (page: Page) =>
  page.locator('.chart-container [data-mark="bar-segment"]')
export const outlines = (page: Page) =>
  page.locator('.chart-container [data-mark="ensemble"] [data-part="control"]')
export const entries = (page: Page) =>
  page.locator('.chart-legend button[data-legend-entry]')
export const rows = (page: Page) => page.locator('[data-tooltip-entry]')

/** The filled bars, in the order of their marks and then of time */
export const getBars = (page: Page) =>
  bars(page).evaluateAll((all) =>
    all
      .map((bar) => ({
        top: Number(bar.getAttribute('y')),
        height: Number(bar.getAttribute('height')),
        x: Number(bar.getAttribute('x')),
        width: Number(bar.getAttribute('width')),
      }))
      .filter(({ height }) => height > 0.01),
  )

/** The levels of the flat parts of an outline, from left to right */
export async function getSteps(page: Page, index = 0) {
  const d = (await outlines(page).nth(index).getAttribute('d'))!
  const points = [...d.matchAll(/([ML])([-\d.e]+),([-\d.e]+)/g)].map(
    ([, command, x, y]) => ({ command, x: Number(x), y: Number(y) }),
  )
  return points.flatMap((point, i) => {
    const next = points[i + 1]
    return next?.command === 'L' && next.y === point.y && next.x > point.x
      ? [{ from: point.x, to: next.x, y: point.y }]
      : []
  })
}

/** The box of the plot once it is the same for some time */
export async function getSettledPlot(page: Page) {
  const plot = page.locator('.chart-container > svg > rect:not([data-layer])')
  await page.evaluate(() => document.fonts.ready)
  let last = ''
  let same = 0
  await expect
    .poll(
      async () => {
        const box = JSON.stringify(await plot.boundingBox())
        same = box === last ? same + 1 : 0
        last = box
        return same
      },
      { intervals: [100] },
    )
    .toBeGreaterThanOrEqual(5)
  return (await plot.boundingBox())!
}

export async function shoot(page: Page, name: string) {
  if (!shots) return
  await page.waitForTimeout(250)
  await page
    .getByTestId('ui-frame')
    .screenshot({ path: `${shots}/${name}.png` })
}

/** A week of 15-minute rain in some showers, with low values between them */
export const quarters = (shift: number, scale: number) =>
  Object.fromEntries(
    Array.from({ length: PERIOD_HOURS * 4 + 1 }, (_, index) => {
      const hour = index / 4
      const shower = Math.max(0, Math.sin((hour - shift) / 7)) ** 6
      const noise = 0.75 + 0.25 * Math.sin(index * 1.7)
      const value = shower * noise * scale + (index % 40 < 3 ? 0.05 : 0)
      return [hour, Number(value.toFixed(2))]
    }),
  )
