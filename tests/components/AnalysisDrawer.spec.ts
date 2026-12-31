import { expect, test, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'analysis/AnalysisDisplayComponent/Default'
const phone = { width: 390, height: 800 }
const desktop = { width: 1400, height: 800 }

const header = (locationId: string, parameterId: string) => ({
  header: { locationId, parameterId, moduleInstanceId: 'Gauges' },
})

/** Two places with a water level and a discharge, and `more` without values */
async function mockWebService(page: Page, more = 0) {
  await page.route('**/test-fews/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/locations')) {
      return route.fulfill({
        json: {
          type: 'FeatureCollection',
          features: [
            'North',
            'South',
            ...Array.from({ length: more }, (_, n) => `Station ${n}`),
          ].map((name, index) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [index / 100, 52] },
            properties: { locationId: name, locationName: `${name} gauge` },
          })),
        },
      })
    }
    if (path.endsWith('/parameters')) {
      return route.fulfill({
        json: {
          timeSeriesParameters: [
            { id: 'H', name: 'Water level' },
            { id: 'Q', name: 'Discharge' },
          ],
        },
      })
    }
    if (path.endsWith('/timeseries')) {
      return route.fulfill({
        json: {
          timeSeries: [
            header('North', 'H'),
            header('South', 'Q'),
            ...Array.from({ length: more }, (_, n) =>
              header(`Station ${n}`, 'H'),
            ),
          ],
        },
      })
    }
    return route.fulfill({ json: {} })
  })
}

const drawer = (page: Page) =>
  page.locator('[data-name="ui-navigation-drawer"]')
const railButton = (page: Page) =>
  page.getByRole('button', { name: 'Data selection' })
const place = (page: Page) =>
  drawer(page).getByRole('option', { name: 'North gauge' })

test.describe('on a phone', () => {
  test.use({ viewport: phone, hasTouch: true })

  test.beforeEach(async ({ page, mount }) => {
    await mockWebService(page)
    await mount(story)
  })

  test('starts closed, and opens over the page', async ({ page }) => {
    await expect(railButton(page)).toHaveAttribute('aria-pressed', 'false')
    await expect(drawer(page)).toHaveCount(0)
    const title = page.getByRole('combobox', { name: 'Collection' })
    const before = (await title.boundingBox())!

    await railButton(page).click()
    const panel = page.getByRole('dialog', { name: 'Analysis selection' })
    await expect(panel).toBeVisible()
    await expect(panel).toHaveAttribute('data-temporary', '')
    await expect(place(page)).toBeVisible()
    await expect
      .poll(async () => (await panel.boundingBox())!.x)
      .toBeCloseTo(0, 0)
    const box = (await panel.boundingBox())!
    expect(box.width).toBeLessThan(phone.width)
    // Nothing of the page moved, nor is it wider than the window
    expect((await title.boundingBox())!.x).toBe(before.x)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(phone.width)
    await expectNoViolations(page, '[data-name="ui-navigation-drawer"]')
  })

  test('closes with Escape and with a press beside it, and keeps what was chosen', async ({
    page,
  }) => {
    await railButton(page).click()
    await place(page).click()
    await expect(place(page)).toHaveAttribute('aria-selected', 'true')

    await page.keyboard.press('Escape')
    await expect(drawer(page)).toHaveCount(0)
    await expect(railButton(page)).toHaveAttribute('aria-pressed', 'false')

    await railButton(page).click()
    await expect(place(page)).toHaveAttribute('aria-selected', 'true')
    await page.mouse.click(phone.width - 10, phone.height / 2)
    await expect(drawer(page)).toHaveCount(0)

    await railButton(page).click()
    await expect(place(page)).toHaveAttribute('aria-selected', 'true')
  })

  test('Escape in an open list of the drawer closes only the list', async ({
    page,
  }) => {
    await railButton(page).click()
    await drawer(page).getByRole('combobox', { name: 'Filter' }).click()
    const option = page.getByRole('option', { name: 'Coast' })
    await expect(option).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(option).toBeHidden()
    await expect(drawer(page)).toBeVisible()
  })

  test('lies beside the page when the window gets wide, and keeps what was chosen', async ({
    page,
  }) => {
    await railButton(page).click()
    await place(page).click()

    // What is open stays open, now beside the page
    await page.setViewportSize(desktop)
    await expect(drawer(page)).not.toHaveAttribute('data-temporary')
    await expect(railButton(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(place(page)).toHaveAttribute('aria-selected', 'true')

    await page.setViewportSize(phone)
    await expect(drawer(page)).toHaveCount(0)
    await expect(railButton(page)).toHaveAttribute('aria-pressed', 'false')
    await railButton(page).click()
    await expect(place(page)).toHaveAttribute('aria-selected', 'true')
  })
})

test('a list of the drawer is where it was after it has been closed', async ({
  mount,
  page,
}) => {
  await page.setViewportSize(phone)
  await mockWebService(page, 200)
  await mount(story)
  await railButton(page).click()
  const list = drawer(page).getByRole('listbox', { name: 'Locations' })
  await expect(place(page)).toBeVisible()
  await list.evaluate((element) => (element.scrollTop = 1500))
  const shown = drawer(page).getByRole('option', { name: 'Station 40 gauge' })
  await expect(shown).toBeVisible()

  for (let time = 0; time < 2; time++) {
    await page.keyboard.press('Escape')
    await expect(drawer(page)).toHaveCount(0)
    await railButton(page).click()
    await expect(shown).toBeVisible()
    expect(await list.evaluate((element) => element.scrollTop)).toBe(1500)
  }
})

test('takes its width beside the page on a desktop', async ({
  mount,
  page,
}) => {
  await page.setViewportSize(desktop)
  await mockWebService(page)
  await mount(story)
  const rail = (await railButton(page).boundingBox())!
  expect(rail.x).toBeLessThan(20)

  await railButton(page).click()
  await expect(railButton(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(place(page)).toBeVisible()
  await expect(drawer(page)).not.toHaveAttribute('data-temporary')
  await expect
    .poll(async () => (await railButton(page).boundingBox())!.x)
    .toBeCloseTo(rail.x + 500, 0)
  // It stays while the page next to it is used
  await page.getByRole('combobox', { name: 'Collection' }).click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(place(page)).toBeVisible()

  await railButton(page).click()
  await expect(railButton(page)).toHaveAttribute('aria-pressed', 'false')
})

/**
 * The elements of the drawer that reach beside it. Tabs are left out: their
 * list scrolls, see the check of the first one.
 */
const beside = (page: Page) =>
  page.evaluate(() => {
    const drawer = document.querySelector('[data-name="ui-navigation-drawer"]')!
    const { left, right } = drawer.getBoundingClientRect()
    return [
      ...drawer.querySelectorAll(
        'button:not([role="tab"]), input, [role="listbox"]',
      ),
    ]
      .filter((element) => {
        const box = element.getBoundingClientRect()
        return box.width > 1 && (box.left < left - 1 || box.right > right + 1)
      })
      .map((element) => element.textContent || element.outerHTML.slice(0, 120))
  })

test.describe('with a finger', () => {
  test.use({ hasTouch: true })

  for (const width of [320, 390]) {
    test(`nothing in the drawer is wider than it, at ${width}px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height: 700 })
      await mockWebService(page)
      await mount(story, { withChart: true })
      for (const name of ['Data selection', 'Analysis']) {
        await page.getByRole('button', { name, exact: true }).click()
        await expect(drawer(page)).toBeVisible()
        // Once the drawer has slid in
        await expect
          .poll(async () => (await drawer(page).boundingBox())!.x)
          .toBeCloseTo(0, 0)
        await expect.poll(() => beside(page)).toEqual([])
        if (name === 'Analysis') {
          // The first tab can always be reached by scrolling
          const first = (await page.getByRole('tab').first().boundingBox())!
          expect(first.x).toBeGreaterThanOrEqual(-0.5)
          await page.getByRole('tab', { name: /resampling/i }).click()
          await expect.poll(() => beside(page)).toEqual([])
        }
        await page.keyboard.press('Escape')
        await expect(drawer(page)).toHaveCount(0)
      }
    })
  }
})
