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
export const entries = (page: Page) =>
  page.locator('.chart-legend button[data-legend-entry]')
export const rows = (page: Page) => page.locator('[data-tooltip-entry]')

/** The bars with a height, in the order of their marks and then of time */
export const getAllBars = (page: Page) =>
  bars(page).evaluateAll((all) =>
    all
      .map((bar) => ({
        top: Number(bar.getAttribute('y')),
        height: Number(bar.getAttribute('height')),
        x: Number(bar.getAttribute('x')),
        width: Number(bar.getAttribute('width')),
        color: bar.getAttribute('fill'),
        opacity: Number(bar.getAttribute('fill-opacity')),
      }))
      .filter(({ height }) => height > 0.01),
  )
/** Those of the first run or the only one */
export const getBars = async (page: Page) =>
  (await getAllBars(page)).filter(({ opacity }) => opacity === 1)
/** Those of the other runs, and those over other ones of the first run */
export const getLightBars = async (page: Page) =>
  (await getAllBars(page)).filter(({ opacity }) => opacity < 1)

/** For each series with many light bars, which are one image: is there a bar */
export const getBarImages = (page: Page) =>
  page.locator('.chart-container canvas').evaluateAll((all) =>
    (all as HTMLCanvasElement[]).map((canvas) => {
      const { width, height } = canvas
      if (!width || !height) return false
      const { data } = canvas
        .getContext('2d')!
        .getImageData(0, 0, width, height)
      return data.some(Boolean)
    }),
  )

/**
 * How much of a period is painted in the images of light bars: the columns of
 * pixels with a color, by hour after the start.
 */
export const getPaintedColumns = (page: Page, from: number, to: number) =>
  page.locator('.chart-container canvas').evaluateAll(
    (all, [first, last]) =>
      (all as HTMLCanvasElement[]).map((canvas) => {
        const left = Math.ceil(canvas.width * first)
        const width = Math.floor(canvas.width * last) - left
        const { data } = canvas
          .getContext('2d')!
          .getImageData(left, 0, width, canvas.height)
        const columns = Array.from({ length: width }, (_, x) =>
          Array.from(
            { length: canvas.height },
            (_, y) => data[4 * (y * width + x) + 3],
          ).some(Boolean),
        )
        return columns.filter(Boolean).length
      }),
    [from / PERIOD_HOURS, to / PERIOD_HOURS],
  )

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
