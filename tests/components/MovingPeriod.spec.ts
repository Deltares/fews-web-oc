/** A display with a period that moves with the time, with a mocked server */
import { expect, test, type Locator, type Page } from '@playwright/test'

const story = 'table/TimeSeriesTableDisplay/FromDisplay'
const minute = 60_000
/** The time of FEWS when the display opens */
const now = Date.UTC(2025, 2, 3, 12, 0, 30)
const displayPeriod = ['2025-03-03T06:00:00Z', '2025-03-03T14:00:00Z']

function piDate(time: number) {
  const [date, rest] = new Date(time).toISOString().split('T')
  return { date, time: rest.slice(0, 8) }
}

/** A value every two minutes in the period and the extra rows asked */
function answer(url: URL) {
  const get = (name: string) => url.searchParams.get(name)
  const step = 2 * minute
  const extra = Number(get('beforeStartTimeCount') ?? 0) * step
  const start = Date.parse(get('startTime') ?? displayPeriod[0]) - extra
  const end = Date.parse(get('endTime') ?? displayPeriod[1])
  const events = []
  for (let time = Math.ceil(start / step) * step; time <= end; time += step) {
    events.push({ ...piDate(time), value: '1.25', flag: '0' })
  }
  const key = get('series')
  const header = {
    type: 'instantaneous',
    moduleInstanceId: 'Import',
    locationId: key,
    parameterId: 'P',
    timeStep: { unit: 'second', multiplier: '120' },
    startDate: piDate(start),
    endDate: piDate(end),
    missVal: '-999.0',
    stationName: key,
    units: 'm',
  }
  return { timeZone: '0.0', timeSeries: [{ header, events }] }
}

async function open(
  page: Page,
  mount: (story: string, props: object) => Promise<Locator>,
  props = {},
) {
  const asked: URL[] = []
  await page.route('**/test-fews/**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/systemtime')) {
      return route.fulfill({ body: new Date(now).toISOString() })
    }
    if (!url.pathname.endsWith('/timeseries')) {
      return route.fulfill({ json: {} })
    }
    // One of the four series is enough to count
    if (url.searchParams.get('series') === 'rainfall') asked.push(url)
    return route.fulfill({ json: answer(url) })
  })
  const component = await mount(story, { movingHours: 8, ...props })
  await expect(component.locator('tbody td .value')).not.toHaveCount(0)
  return { component, asked }
}

/** Two minutes later; waits for the answers */
async function synchronise(component: Locator, asked: URL[]) {
  const before = asked.length
  await component.getByTestId('minutes').click()
  await expect.poll(() => asked.length).toBe(before + 1)
  // The table takes over its rows with a delay
  await component.page().waitForTimeout(700)
}

const row = (component: Locator, time: number) =>
  component.locator(`tbody tr[data-row-id="${new Date(time).toISOString()}"]`)
const top = (locator: Locator) =>
  locator.evaluate((element) => element.getBoundingClientRect().top)

test('the table keeps its place and has the new row', async ({
  mount,
  page,
}) => {
  const { component, asked } = await open(page, mount)
  const newest = Date.UTC(2025, 2, 3, 12)
  await expect(row(component, newest)).toBeInViewport()
  // No rows after now, although these are asked
  await expect(row(component, newest + 2 * minute)).toHaveCount(0)

  await component.locator('thead').hover()
  await page.mouse.wheel(0, 1500)
  await page.waitForTimeout(500)
  const id = await component
    .locator('tbody tr[data-row-id]')
    .nth(12)
    .getAttribute('data-row-id')
  const read = row(component, Date.parse(id!))
  const before = await top(read)
  for (let i = 0; i < 4; i++) await synchronise(component, asked)
  expect(Math.abs((await top(read)) - before)).toBeLessThan(2)

  await component.locator('thead').hover()
  await page.mouse.wheel(0, -9000)
  await expect(row(component, newest + 8 * minute)).toBeInViewport()
  await expect(row(component, newest + 10 * minute)).toHaveCount(0)
})

test('an edit that is not saved stays, and nothing is asked for it', async ({
  mount,
  page,
}) => {
  const { component, asked } = await open(page, mount)
  await component.getByRole('button', { name: 'Edit data' }).click()
  const rows = component.locator('tbody tr[data-row-id]')
  const ids = () =>
    rows.evaluateAll((all) => all.map((element) => element.dataset.rowId))
  const before = await ids()
  const count = asked.length
  for (let i = 0; i < 5; i++) {
    await component.getByTestId('minutes').click()
    await page.waitForTimeout(150)
  }
  await page.waitForTimeout(700)
  expect(asked).toHaveLength(count)
  expect(await ids()).toEqual(before)
})

/** Zooms the chart to a part in the middle, and gives the button of the zoom */
async function zoom(component: Locator) {
  const plot = component.locator('.chart-v5 .chart-container > svg').first()
  const box = (await plot.boundingBox())!
  const y = box.y + box.height / 2
  const { mouse } = component.page()
  await mouse.move(box.x + box.width * 0.4, y)
  await mouse.down()
  await mouse.move(box.x + box.width * 0.7, y, { steps: 5 })
  await mouse.up()
  const reset = component
    .locator('.chart-v5 button', { hasText: /–|Reset/ })
    .first()
  await expect(reset).toBeVisible()
  return reset
}

test('the zoom of a chart stays, and the axis moves without it', async ({
  mount,
  page,
}) => {
  const { component, asked } = await open(page, mount)
  await component.getByTestId('chart').click()
  const plot = component.locator('.chart-v5 .chart-container > svg').first()
  await expect(plot).toBeVisible()
  await page.waitForTimeout(500)
  const firstTick = component.locator('.chart-v5 svg text', { hasText: ':00' })
  const tickLeft = () =>
    firstTick.first().evaluate((tick) => tick.getBoundingClientRect().left)

  // Two of 480 minutes is a few pixels
  const left = await tickLeft()
  await synchronise(component, asked)
  await expect.poll(tickLeft).toBeLessThan(left - 1)

  const reset = await zoom(component)
  await page.waitForTimeout(900)
  const zoomed = await reset.textContent()
  const count = asked.length
  await synchronise(component, asked)
  expect(await reset.textContent()).toBe(zoomed)
  // The same part is asked again, not that of the period
  expect(asked[count].search).toBe(asked[count - 1].search)
})

for (const [name, openSide] of [
  ['only a start', 'end'],
  ['only an end', 'start'],
]) {
  test(`the zoom stays with a period that has ${name}`, async ({
    mount,
    page,
  }) => {
    const props = { openSides: [openSide], displayPeriod }
    const { component, asked } = await open(page, mount, props)
    await component.getByTestId('chart').click()
    await expect(component.locator('.chart-v5 svg').first()).toBeVisible()
    await page.waitForTimeout(500)

    const reset = await zoom(component)
    await page.waitForTimeout(900)
    const zoomed = await reset.textContent()
    for (let i = 0; i < 2; i++) await synchronise(component, asked)
    await expect(reset).toHaveText(zoomed!, { timeout: 1000 })

    // Another configured period and a new choice show the whole period
    await component.getByTestId('other-period').click()
    await expect(reset).toHaveCount(0)
    await page.waitForTimeout(500)
    await zoom(component)
    await component.getByTestId('select-period').click()
    await expect(reset).toHaveCount(0)
  })
}
