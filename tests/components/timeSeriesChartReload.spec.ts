/** Charts that load another period, with the real composable and a mocked server */
import { expect, test, type Page, type Route } from '@playwright/test'

const story = 'charts/v5/TimeSeriesChartV5/LiveStates'

/** Answers like the webservice, with no values for the request `first` */
function answer(route: Route, fails: boolean) {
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
          events: key === 'first' ? [] : events,
        },
      ],
    },
  })
}

async function mockServer(page: Page) {
  const server = { held: false, fails: false, waiting: [] as Route[] }
  await page.route('**/story-fews/**', async (route) => {
    if (server.held) server.waiting.push(route)
    else await answer(route, server.fails)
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
