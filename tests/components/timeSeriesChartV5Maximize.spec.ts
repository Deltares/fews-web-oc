import { expect, test, type Page } from '@playwright/test'

async function routeTwoCharts(page: Page) {
  await page.route('**/test-fews/**', (route) =>
    route.fulfill({ json: { permissions: [] } }),
  )
  await page.route('**/topology/actions**', (route) =>
    route.fulfill({
      json: {
        results: [
          {
            requests: [{ key: 'level', request: '/timeseries?test=1' }],
            config: {
              timeSeriesDisplay: {
                title: 'Two charts',
                plotId: 'plot-1',
                index: 0,
                period: {
                  startDate: { date: '2026-01-01', time: '00:00:00' },
                  endDate: { date: '2026-01-10', time: '00:00:00' },
                },
                subplots: [0, 1].map((index) => ({
                  items: [
                    {
                      request: 'level',
                      type: 'line',
                      lineStyle: 'solid',
                      color: '#000000',
                      legend: `Level ${index}`,
                      visibleInLegend: true,
                      legend: `Level ${index}`,
                      visibleInPlot: true,
                      yAxis: { axisPosition: 'left', axisLabel: 'Level' },
                    },
                  ],
                })),
              },
            },
          },
        ],
      },
    }),
  )
  await page.route('**/timeseries?**', (route) =>
    route.fulfill({
      json: {
        version: '1.25',
        timeZone: 0,
        timeSeries: [
          {
            header: {
              type: 'instantaneous',
              locationId: 'test',
              parameterId: 'level',
              units: 'm',
              missVal: '-999',
              startDate: { date: '2026-01-01', time: '00:00:00' },
              endDate: { date: '2026-01-10', time: '00:00:00' },
            },
            events: ['01', '05', '10'].map((day, index) => ({
              date: `2026-01-${day}`,
              time: '00:00:00',
              value: String(index),
              flag: '0',
            })),
          },
        ],
      },
    }),
  )
}

test('a maximized v5 chart keeps its plot width when the browser reports the hidden chart late', async ({
  mount,
  page,
}) => {
  // The chart library pauses a hidden plot in an IntersectionObserver callback.
  // On a busy computer that comes after the next frames; make that certain.
  await page.addInitScript(() => {
    const Native = window.IntersectionObserver
    window.IntersectionObserver = class extends Native {
      constructor(
        callback: IntersectionObserverCallback,
        options?: IntersectionObserverInit,
      ) {
        super(async (entries, observer) => {
          for (let frame = 0; frame < 10; frame++) {
            await new Promise(requestAnimationFrame)
          }
          callback(entries, observer)
        }, options)
      }
    }
  })
  await page.reload()
  await routeTwoCharts(page)

  const component = await mount('timeseries/TimeSeriesDisplay/SelectionMenu', {
    showCharts: true,
    engine: 'v5',
  })
  const charts = component.locator('.chart-v5')
  const plotSize = (index: number) =>
    charts
      .nth(index)
      .locator('.chart-container > svg > rect:not([data-layer])')
      .evaluate((rect) => ({
        width: Number(rect.getAttribute('width')),
        height: Number(rect.getAttribute('height')),
      }))
  await expect(charts).toHaveCount(2)
  await expect.poll(async () => (await plotSize(0)).width).toBeGreaterThan(200)
  const { width, height } = await plotSize(0)

  await charts.first().hover()
  await charts
    .first()
    .getByRole('button', { name: 'Show only this chart' })
    .click()
  await expect(charts.nth(1)).toBeHidden()
  await expect
    .poll(async () => (await plotSize(0)).height)
    .toBeGreaterThan(height)
  // Wait until the late callbacks have run too
  await page.evaluate(async () => {
    for (let frame = 0; frame < 20; frame++) {
      await new Promise(requestAnimationFrame)
    }
  })
  expect((await plotSize(0)).width).toBe(width)

  await charts.first().getByRole('button', { name: 'Show all charts' }).click()
  await expect(charts.nth(1)).toBeVisible()
  await expect.poll(() => plotSize(0)).toEqual({ width, height })
  await expect.poll(() => plotSize(1)).toEqual({ width, height })
})

test('Escape shows all charts again, after an open menu', async ({
  mount,
  page,
}) => {
  await routeTwoCharts(page)
  // With a second display there is a plot selection, a popover to close
  await page.route('**/topology/actions**', async (route) => {
    const response = {
      requests: [{ key: 'level', request: '/timeseries?test=1' }],
      config: {
        timeSeriesDisplay: {
          title: 'Two charts',
          plotId: 'plot-1',
          index: 0,
          subplots: [0, 1].map((index) => ({
            items: [
              {
                request: 'level',
                type: 'line',
                lineStyle: 'solid',
                color: '#000000',
                legend: `Level ${index}`,
                visibleInLegend: true,
                visibleInPlot: true,
                yAxis: { axisPosition: 'left', axisLabel: 'Level' },
              },
            ],
          })),
        },
      },
    }
    const other = structuredClone(response)
    other.config.timeSeriesDisplay.plotId = 'plot-2'
    other.config.timeSeriesDisplay.title = 'Other display'
    await route.fulfill({ json: { results: [response, other] } })
  })
  const component = await mount('timeseries/TimeSeriesDisplay/SelectionMenu', {
    showCharts: true,
    engine: 'v5',
  })
  const charts = component.locator('.chart-v5')
  await expect(charts).toHaveCount(2)
  const button = charts
    .first()
    .getByRole('button', { name: 'Show only this chart' })
  await button.click()
  const showAll = charts
    .first()
    .getByRole('button', { name: 'Show all charts' })
  await expect(showAll).toBeFocused()
  await expect(charts.nth(1)).toBeHidden()

  // The open plot selection takes the first Escape
  await component
    .getByRole('button', { name: 'Two charts', exact: true })
    .click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(charts.nth(1)).toBeHidden()

  await showAll.focus()
  await page.keyboard.press('Escape')
  await expect(charts.nth(1)).toBeVisible()
  await expect(button).toBeFocused()
})
