/** Charts that load another period, with the real composable and a mocked server */
import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test'

const story = 'charts/v5/TimeSeriesChartV5/LiveStates'

/** Answers like the webservice, with no values for the request `first` */
function answer(route: Route, fails: boolean, empty = false) {
  if (fails) return route.fulfill({ status: 500 })
  const url = new URL(route.request().url())
  const key = url.searchParams.get('locationIds')
  const [date, time] = url.searchParams.get('startTime')!.split('T')
  const startDate = { date, time: time.replace('Z', '') }
  // Two days into the period, so still within it after moving a day
  const inPeriod = new Date(`${date}T00:00:00Z`)
  inPeriod.setUTCDate(inPeriod.getUTCDate() + 2)
  const events = [0, 1].map((hour) => ({
    date: inPeriod.toISOString().slice(0, 10),
    time: `0${hour * 6}:00:00`,
    value: `${hour + 1}`,
    flag: '0',
  }))
  return route.fulfill({
    json: {
      timeSeries: [
        {
          header: {
            stationName: key,
            parameterId: 'level',
            moduleInstanceId: 'module',
            missVal: '-999',
            startDate,
            endDate: startDate,
          },
          events: empty || key?.startsWith('first') ? [] : events,
        },
      ],
    },
  })
}

async function mockServer(page: Page) {
  const server = {
    held: false,
    fails: false,
    empty: false,
    waiting: [] as Route[],
  }
  await page.route('**/story-fews/**', async (route) => {
    if (server.held) server.waiting.push(route)
    else await answer(route, server.fails, server.empty)
  })
  return server
}

test('a message stays as it is until the new period is loaded', async ({
  mount,
  page,
}) => {
  const server = await mockServer(page)
  const component = await mount(story)
  const charts = component.locator('.chart-v5')
  const heights = () =>
    charts.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().height),
    )
  const oldText = component.getByText('No values from 3 to 22 May 2026.')
  await expect(oldText).toBeVisible()
  await expect.poll(async () => (await heights())[0]).toBeLessThan(250)
  // The legends come with the plots, and take height as well
  await expect(component.locator('.chart-legend')).toHaveCount(2)
  const before = await heights()

  server.held = true
  await component.getByRole('button', { name: 'Next day' }).click()
  await expect.poll(() => server.waiting.length).toBe(2)
  await expect(oldText).toBeVisible()
  expect(await heights()).toEqual(before)

  await Promise.all(server.waiting.map((route) => answer(route, false)))
  await expect(
    component.getByText('No values from 4 to 23 May 2026.'),
  ).toBeVisible()
  expect(await heights()).toEqual(before)
})

test('an ensemble without values says so', async ({ mount, page }) => {
  await page.route('**/story-fews/**', async (route) => {
    const header = {
      stationName: 'Station',
      parameterId: 'level',
      moduleInstanceId: 'module',
      missVal: '-999',
      ensembleId: 'ensemble',
      startDate: { date: '2026-05-03', time: '00:00:00' },
      endDate: { date: '2026-05-22', time: '00:00:00' },
    }
    await route.fulfill({
      json: {
        timeSeries: ['1', '2'].map((ensembleMemberId) => ({
          header: { ...header, ensembleMemberId },
          events: [],
        })),
      },
    })
  })
  const component = await mount(story)
  const chart = component.locator('.chart-v5').first()

  await expect(
    chart.getByText('No values from 3 to 22 May 2026.'),
  ).toBeVisible()
  await expect(chart.locator('.chart-container > svg')).toBeVisible()
  await expect(component.getByText('This chart cannot be shown.')).toHaveCount(
    0,
  )
})

test('a failed load of a moved period keeps the lines', async ({
  mount,
  page,
}) => {
  const server = await mockServer(page)
  const component = await mount(story)
  const chart = component.locator('.chart-v5').nth(1)
  const lines = chart.locator('[data-mark="line"]')
  await expect(lines.first()).toBeAttached()

  server.fails = true
  await component.getByRole('button', { name: 'Next day' }).click()

  await expect(
    chart.getByText('Some values could not be loaded.'),
  ).toBeVisible()
  await expect(chart.getByRole('button', { name: 'Try again' })).toBeVisible()
  await expect(lines.first()).toBeAttached()
  await expect(chart.locator('.chart-message')).toHaveCount(0)
})

/** The second chart, which has values, zoomed in */
async function mountZoomed(
  page: Page,
  mount: (id: string) => Promise<Locator>,
) {
  const server = await mockServer(page)
  const component = await mount(story)
  const chart = component.locator('.chart-v5').nth(1)
  await expect(chart.locator('[data-mark="line"]').first()).toBeAttached()
  await component.getByRole('button', { name: 'Zoom in' }).click()
  await expect(component.getByTestId('domain')).toContainText('2026-05-04')
  return { server, component, chart }
}

const noValuesZoomed = 'No values from 4 to 11 May 2026.'

test('zoomed, other data without values says so', async ({ mount, page }) => {
  const { server, component, chart } = await mountZoomed(page, mount)

  server.empty = true
  await component.getByRole('button', { name: 'Other location' }).click()

  await expect(chart.getByText(noValuesZoomed)).toBeVisible()
})

test('zoomed, trying again without values says so', async ({ mount, page }) => {
  const { server, component, chart } = await mountZoomed(page, mount)

  server.fails = true
  await component.getByRole('button', { name: 'Other location' }).click()
  await expect(chart.getByText('The values could not be loaded.')).toBeVisible()
  server.fails = false
  server.empty = true
  await chart.getByRole('button', { name: 'Try again' }).click()

  await expect(chart.getByText(noValuesZoomed)).toBeVisible()
})

test('zoomed, the message returns after a failed refresh', async ({
  mount,
  page,
}) => {
  const server = await mockServer(page)
  const component = await mount(story)
  const chart = component.locator('.chart-v5').first()
  await expect(chart.getByText('No values from')).toBeVisible()
  await component.getByRole('button', { name: 'Zoom in' }).click()
  await expect(chart.getByText(noValuesZoomed)).toBeVisible()

  server.fails = true
  await component.getByRole('button', { name: 'Refresh' }).click()
  await expect(chart.getByText('The values could not be loaded.')).toBeVisible()
  server.fails = false
  await component.getByRole('button', { name: 'Refresh' }).click()

  await expect(chart.getByText(noValuesZoomed)).toBeVisible()
})

test('a zoom that stays while the period moves names the zoomed range', async ({
  mount,
  page,
}) => {
  const { server, component, chart } = await mountZoomed(page, mount)

  server.empty = true
  await component.getByRole('button', { name: 'Next day' }).click()
  await component.getByRole('button', { name: 'Refresh' }).click()

  await expect(chart.getByText(noValuesZoomed)).toBeVisible()
})

for (const [index, name] of [
  [0, 'a low chart'],
  [1, 'the other chart'],
] as const) {
  test(`the zoom of ${name} with a message can be changed and reset`, async ({
    mount,
    page,
  }) => {
    const { server, component } = await mountZoomed(page, mount)
    server.empty = true
    await component.getByRole('button', { name: 'Refresh' }).click()
    const chart = component.locator('.chart-v5').nth(index)
    await expect(chart.getByText(noValuesZoomed)).toBeVisible()

    // The axes stay, and dragging over the plot zooms further
    await expect(chart.locator('svg.fews-chart')).toContainText('May')
    const domain = component.getByTestId('domain')
    const before = await domain.textContent()
    const plot = chart.locator(
      '.chart-container > svg > rect:not([data-layer])',
    )
    // The plot of a low chart follows on the next frame
    await expect
      .poll(async () => (await plot.boundingBox())?.height)
      .toBeLessThan(100)
    const box = (await plot.boundingBox())!
    const y = box.y + box.height * 0.8
    await page.mouse.move(box.x + box.width * 0.1, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.4, y, { steps: 5 })
    await page.mouse.up()
    await expect(domain).not.toHaveText(before!)

    await chart.getByRole('button', { name: /^Reset zoom/ }).click()

    await expect(domain).toHaveText('')
  })
}
