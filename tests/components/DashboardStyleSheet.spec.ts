import { expect, test, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'
import { mockDashboardWebService } from './dashboardMocks'

const story = 'dashboard/DashboardDisplay/Panels'
const grid = `
.dashboard-container {
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  grid-template-areas: 'a b' 'c d';
}`

/** The style sheet of the dashboard answers as `answer` says at that time */
async function styleSheet(page: Page, answer: () => number | Promise<number>) {
  await page.route('**/test-fews/**/story-dashboard.css*', async (route) => {
    const status = await answer()
    await route.fulfill(
      status === 200
        ? { contentType: 'text/css', body: grid }
        : { status, contentType: 'text/plain', body: 'Not there' },
    )
  })
}

const panels = (page: Page) => page.locator('.dashboard-panel')
const boxes = (page: Page) =>
  panels(page).evaluateAll((all) =>
    all.map((panel) => panel.getBoundingClientRect().toJSON()),
  )
const message = (page: Page) =>
  page.getByRole('alert').filter({ hasText: 'layout of this dashboard' })

test('shows that it is loading until the style sheet is there', async ({
  mount,
  page,
}) => {
  await mockDashboardWebService(page)
  let answer = (_status: number) => {}
  const status = new Promise<number>((resolve) => (answer = resolve))
  await styleSheet(page, () => status)
  await mount(story)
  const loading = page.getByRole('progressbar', { name: 'Loading' })
  await expect(loading).toBeVisible()
  await expect(panels(page)).toHaveCount(0)
  answer(200)
  await expect(panels(page)).toHaveCount(4)
  await expect(loading).toHaveCount(0)
  await expect(message(page)).toHaveCount(0)
})

test('stacks the panels without the style sheet, and tries again', async ({
  mount,
  page,
}) => {
  await mockDashboardWebService(page)
  let status = 404
  await styleSheet(page, () => status)
  await mount(story)
  await expect(message(page)).toBeVisible()
  await expect(panels(page)).toHaveCount(4)

  // Under each other, in the order of the configuration, each high enough
  const stacked = await boxes(page)
  for (const [index, panel] of stacked.entries()) {
    expect(panel.height).toBeGreaterThanOrEqual(256)
    expect(panel.width).toBeGreaterThan(1000)
    if (index > 0) {
      expect(panel.y).toBeGreaterThanOrEqual(stacked[index - 1].bottom)
    }
  }
  const area = page.locator('.dashboard-container')
  expect(await area.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(
    true,
  )
  await expectNoViolations(page, '[data-name="ui-alert"]')

  // Another failure leaves everything as it is
  await panels(page)
    .first()
    .evaluate((el) => el.setAttribute('data-same', ''))
  const retry = page.getByRole('button', { name: 'Try again' })
  await retry.click()
  await expect(retry).not.toHaveAttribute('aria-busy')
  await expect(message(page)).toBeVisible()

  status = 200
  await retry.click()
  await expect(message(page)).toHaveCount(0)
  // The panels are the same ones, now in the grid
  await expect(panels(page).first()).toHaveAttribute('data-same', '')
  const [first, second] = await boxes(page)
  expect(second.y).toBe(first.y)
  expect(second.x).toBeGreaterThanOrEqual(first.right)
})

test('an enlarged panel fills the area without the style sheet', async ({
  mount,
  page,
}) => {
  await mockDashboardWebService(page)
  await styleSheet(page, () => 500)
  await mount(story)
  await expect(message(page)).toBeVisible()
  const panel = panels(page).nth(1)
  await panel.getByRole('button', { name: /^Enlarge / }).click()
  const area = (await page.locator('.dashboard-area').boundingBox())!
  await expect
    .poll(async () => (await panel.boundingBox())!.height)
    .toBeCloseTo(area.height, 0)
  await expect(message(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect
    .poll(async () => (await panel.boundingBox())!.height)
    .toBeLessThan(area.height)
})
