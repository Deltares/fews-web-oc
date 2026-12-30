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
  // How long after it came the loading circle was first to be seen
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const circle = document.querySelector('[role="progressbar"]')
      if (!circle) return
      observer.disconnect()
      const added = performance.now()
      const look = () => {
        if (getComputedStyle(circle).visibility === 'hidden') {
          requestAnimationFrame(look)
        } else {
          document.body.dataset.shownAfter = `${performance.now() - added}`
        }
      }
      look()
    })
    observer.observe(document, { childList: true, subtree: true })
  })
  await page.reload()
  await mockDashboardWebService(page)
  let answer = (_status: number) => {}
  const status = new Promise<number>((resolve) => (answer = resolve))
  await styleSheet(page, () => status)
  await mount(story)
  const loading = page.getByRole('progressbar', { name: 'Loading' })
  await expect(loading).toBeVisible()
  await expect(panels(page)).toHaveCount(0)
  const shownAfter = await page.locator('body').getAttribute('data-shown-after')
  expect(Number(shownAfter)).toBeGreaterThan(150)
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

const answerWith = (page: Page, contentType: string, body: string) =>
  page.route('**/test-fews/**/story-dashboard.css*', (route) =>
    route.fulfill({ contentType, body }),
  )

/** Where the panels start, to tell whether they lie on top of each other */
const places = async (page: Page) =>
  new Set((await boxes(page)).map(({ x, y }) => `${x},${y}`)).size

const signInPage =
  '<!DOCTYPE html><html><head><style>body { margin: 0 }</style></head>' +
  '<body><p>Sign in</p></body></html>'

for (const [answer, contentType, body] of [
  ['a page', 'text/html', signInPage],
  ['an empty sheet', 'text/css', ''],
]) {
  test(`${answer} in place of the style sheet has failed`, async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page)
    await answerWith(page, contentType, body)
    await mount(story)
    await expect(message(page)).toBeVisible()
    await expect(panels(page)).toHaveCount(4)
    expect(await places(page)).toBe(4)
  })
}

test.describe('a style sheet of which the rules cannot be read', () => {
  // As the browser does for a sheet of another origin
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const prototype = CSSStyleSheet.prototype
      const rules = Object.getOwnPropertyDescriptor(prototype, 'cssRules')!
      Object.defineProperty(prototype, 'cssRules', {
        configurable: true,
        get(this: CSSStyleSheet) {
          if (this.href?.includes('story-dashboard')) {
            throw new DOMException('Not allowed', 'SecurityError')
          }
          return rules.get!.call(this)
        },
      })
    })
    await page.reload()
    await mockDashboardWebService(page)
  })

  const unread = 'does not place the panels'
  // Columns without areas, and each panel in a place of its own
  const ownPlaces = `.dashboard-container { grid-template-columns: 1fr 1fr }
    .dashboard-panel:nth-of-type(1) { grid-area: 1 / 1 !important }
    .dashboard-panel:nth-of-type(2) { grid-area: 1 / 2 !important }
    .dashboard-panel:nth-of-type(3) { grid-area: 2 / 1 !important }
    .dashboard-panel:nth-of-type(4) { grid-area: 2 / 2 !important }`

  test(`has failed when it ${unread}`, async ({ mount, page }) => {
    await answerWith(page, 'text/css', 'body { margin: 0 }')
    await mount(story)
    await expect(message(page)).toBeVisible()
    expect(await places(page)).toBe(4)
    // Judged again after another try
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(message(page)).toBeVisible()
    await expect.poll(() => places(page)).toBe(4)
  })

  for (const [name, css] of [
    ['areas', grid],
    ['no grid', '.dashboard-area .dashboard-container { display: flex }'],
    ['places of its own', ownPlaces],
  ]) {
    test(`is kept with ${name}`, async ({ mount, page }) => {
      await answerWith(page, 'text/css', css)
      await mount(story)
      await expect(panels(page)).toHaveCount(4)
      await expect.poll(() => places(page)).toBe(4)
      await expect(message(page)).toHaveCount(0)
    })
  }

  test('is kept when it hides panels', async ({ mount, page }) => {
    await answerWith(
      page,
      'text/css',
      `${ownPlaces}
       .dashboard-panel:nth-of-type(n + 3) { display: none !important }`,
    )
    await mount(story)
    await expect(panels(page).nth(1)).toBeVisible()
    await expect(panels(page).nth(2)).toBeHidden()
    await expect(message(page)).toHaveCount(0)
  })

  test('is kept when a panel is enlarged while it is tried again', async ({
    mount,
    page,
  }) => {
    let status = 404
    await page.route('**/test-fews/**/story-dashboard.css*', (route) =>
      route.fulfill({ status, contentType: 'text/css', body: ownPlaces }),
    )
    await mount(story)
    await expect(message(page)).toBeVisible()
    const panel = panels(page).nth(1)
    await panel.getByRole('button', { name: /^Enlarge / }).click()
    status = 200
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(message(page)).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect.poll(() => places(page)).toBe(4)
    await expect(message(page)).toHaveCount(0)
  })
})
