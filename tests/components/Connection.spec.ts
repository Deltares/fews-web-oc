import { expect, test, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'layouts/DefaultLayout/Page'
const phone = { width: 390, height: 800 }
const narrowest = { width: 320, height: 640 }
const desktop = { width: 1280, height: 800 }
// The last answer is at 23:10 in Amsterdam
const LAST_ANSWER = '2026-12-29T22:10:00Z'

test.use({ timezoneId: 'Europe/Amsterdam', locale: 'en-GB' })

const mark = (page: Page) => page.getByTestId('connection-mark')
const more = (page: Page) =>
  page.getByRole('button', { name: 'More', exact: true })
const announcer = (page: Page) =>
  page.locator('[data-ui-sdk-announcer][aria-live="polite"]')

/** Every text the live region has had, as a screen reader says it */
async function recordAnnouncements(page: Page) {
  await expect(announcer(page)).toBeAttached()
  await page.evaluate(() => {
    const said: string[] = []
    Object.assign(window, { said })
    const region = document.querySelector('[data-ui-sdk-announcer=""]')!
    new MutationObserver(() => {
      if (region.textContent) said.push(region.textContent)
    }).observe(region, { childList: true, characterData: true, subtree: true })
  })
  return () =>
    page.evaluate(() => (window as unknown as { said: string[] }).said)
}

/** The requests to FEWS, of which the network can be taken away */
async function mockFews(page: Page, { failedImports = false } = {}) {
  const network = { isDown: false }
  await page.clock.install({ time: new Date(LAST_ANSWER) })
  await page.route('**/test-fews/**', (route) => {
    const url = route.request().url().toLowerCase()
    if (network.isDown) return route.abort('internetdisconnected')
    if (url.includes('systemtime')) {
      return route.fulfill({ body: LAST_ANSWER })
    }
    if (failedImports && url.includes('import')) {
      const importStatus = [
        { mcId: 'mc', dataFeed: 'Radar', directory: 'r', filesFailedCount: 3 },
      ]
      return route.fulfill({ json: { importStatus } })
    }
    // Without this the status of the tasks is not available
    const json = { workflows: [], moduleRunTimes: [], taskRuns: [] }
    return route.fulfill({ json })
  })
  return network
}

/** A request for the time without an answer, and another one 5 s later */
async function loseConnection(page: Page, network: { isDown: boolean }) {
  network.isDown = true
  await page.clock.runFor(60_000)
  await page.clock.runFor(5_000)
}

test('marks the header when FEWS gives no answer, until it does', async ({
  mount,
  page,
}) => {
  await page.setViewportSize(desktop)
  const network = await mockFews(page)
  await mount(story)
  await expect(page.getByRole('banner')).toContainText('23:10')
  const said = await recordAnnouncements(page)

  network.isDown = true
  await page.clock.runFor(60_000)
  await expect(mark(page)).toHaveCount(0)
  await page.clock.runFor(5_000)

  await expect(mark(page)).toHaveAccessibleName('No connection since 23:10')
  await expect(mark(page).getByText('No connection since 23:10')).toBeVisible()
  await expectNoViolations(page, 'header [data-testid=connection-mark]')

  // Said once, also after more requests without an answer
  await page.clock.runFor(120_000)
  const lost = () =>
    said().then((texts) => texts.filter((text) => text.includes('23:10')))
  expect(await lost()).toEqual(['No connection since 23:10'])

  await mark(page).click()
  const popover = page.getByRole('dialog')
  await expect(popover).toContainText('FEWS does not answer')
  await expectNoViolations(page, '[data-name="ui-popover"]')
  network.isDown = false
  await popover.getByRole('button', { name: 'Try again' }).click()

  await expect(mark(page)).toHaveCount(0)
  await expect(popover).toHaveCount(0)
  // The focus does not get lost with the mark
  await expect(page.getByRole('main')).toBeFocused()
  await page.clock.runFor(1_000)
  await expect(announcer(page)).toHaveText('Connection with FEWS restored')
})

test('is an icon on a narrow header, with the rest behind a tap', async ({
  mount,
  page,
}) => {
  await page.setViewportSize(narrowest)
  const network = await mockFews(page)
  await mount(story)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Inland – Map',
  )
  await loseConnection(page, network)

  const button = mark(page)
  await expect(button).toBeInViewport({ ratio: 1 })
  await expect(more(page)).toBeInViewport({ ratio: 1 })
  expect((await button.boundingBox())!.width).toBeLessThanOrEqual(44)
  await expect(button).toHaveAccessibleName('No connection since 23:10')

  await button.click()
  const popover = page.getByRole('dialog')
  await expect(popover).toContainText('No connection since 23:10')
  await expect(popover).toBeInViewport({ ratio: 1 })
  await expect(popover.getByRole('button', { name: 'Try again' })).toBeVisible()
})

test('says it in German too', async ({ mount, page }) => {
  await page.setViewportSize(desktop)
  const network = await mockFews(page)
  await mount(story)
  await expect(page.getByRole('banner')).toContainText('23:10')
  await page.getByTestId('german').dispatchEvent('click')
  await loseConnection(page, network)

  await expect(mark(page)).toHaveAccessibleName('Keine Verbindung seit 23:10')
})

test.describe('the button of the menu on a phone', () => {
  for (const viewport of [phone, narrowest]) {
    test(`counts what failed, without extra width, at ${viewport.width} px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize(viewport)
      await mockFews(page, { failedImports: true })
      await mount(story)
      const button = more(page)
      await page.clock.runFor(1_000)

      const badge = button.locator('[data-name="ui-count-badge"]')
      await expect(badge).toHaveAttribute('data-count', '1')
      await expect(button).toHaveAttribute(
        'aria-description',
        '1 import with failed files',
      )
      const box = (await button.boundingBox())!
      expect(box.width).toBe(box.height)
      // Beside the dots, which stay readable, and still on the screen
      const count = (await badge.boundingBox())!
      expect(count.x).toBeGreaterThanOrEqual(box.x + box.width / 2 + 1)
      expect(count.x + count.width).toBeLessThanOrEqual(viewport.width)
      await expect(button).toBeInViewport({ ratio: 1 })
      await expectNoViolations(page, 'header [aria-label="More"]')
    })
  }

  test('says that a status is not known, without announcing it', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize(phone)
    await mockFews(page)
    await page.route(/test-fews.*import/i, (route) =>
      route.fulfill({ status: 500 }),
    )
    await mount(story)
    const said = await recordAnnouncements(page)
    await page.clock.runFor(61_000)

    const button = more(page)
    await expect(button.getByTestId('status-unavailable')).toBeVisible()
    await expect(button).toHaveAttribute(
      'aria-description',
      /Import status not available since/,
    )
    expect((await said()).join()).not.toContain('Import status')
  })
})
