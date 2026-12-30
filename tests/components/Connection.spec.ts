import { expect, test, type Page } from '@playwright/test'
import { announcer, recordAnnouncements } from './announcements'
import { expectNoViolations } from './axe'
import { measureTouchAreas } from './touchAreas'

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

/** The requests to FEWS, of which the network can be taken away */
async function mockFews(
  page: Page,
  { failedImports = false, now = LAST_ANSWER } = {},
) {
  const network = { isDown: false, timeAnswers: 0 }
  await page.clock.install({ time: new Date(now) })
  await page.route('**/test-fews/**', (route) => {
    const url = route.request().url().toLowerCase()
    if (network.isDown) return route.abort('internetdisconnected')
    if (url.includes('systemtime')) {
      network.timeAnswers++
      return route.fulfill({ body: now })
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

/** A request for the time without an answer, and another one some 5 s later */
async function loseConnection(
  page: Page,
  network: Awaited<ReturnType<typeof mockFews>>,
) {
  // Without a first answer there is no mark
  await expect.poll(() => network.timeAnswers).toBeGreaterThan(0)
  await page.waitForTimeout(100)
  network.isDown = true
  await page.clock.runFor(60_000)
  await page.clock.runFor(6_000)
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
  await page.clock.runFor(6_000)

  await expect(mark(page)).toHaveAccessibleName('No connection since 23:10')
  await expect(mark(page).locator('[aria-hidden]').last()).toBeVisible()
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

test('shows that it is busy while it tries again', async ({ mount, page }) => {
  await page.setViewportSize(desktop)
  const network = await mockFews(page)
  await mount(story)
  await loseConnection(page, network)
  await mark(page).click()
  const retry = page.getByRole('dialog').getByRole('button')
  // No answer comes
  await page.route('**/systemtime*', () => {})

  await retry.click()

  await expect(retry).toHaveAttribute('aria-busy', 'true')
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

  for (const width of [390, 320]) {
    test(`keeps its marks off the icon next to it at ${width} px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height: 640 })
      const network = await mockFews(page, { failedImports: true })
      await mount(story)
      await expect(
        more(page).locator('[data-name="ui-count-badge"]'),
      ).toHaveCount(1)
      await loseConnection(page, network)
      await expect(mark(page)).toBeVisible()
      await page.clock.runFor(60_000)
      const unknown = more(page).getByTestId('status-unavailable')
      await expect(unknown).toBeVisible()

      const icon = (await mark(page)
        .locator('[data-name="connection-mark-content"]')
        .boundingBox())!
      const button = (await more(page).boundingBox())!
      for (const sign of [
        more(page).locator('[data-name="ui-count-badge"]'),
        unknown,
      ]) {
        const box = (await sign.boundingBox())!
        expect(box.x).toBeGreaterThan(button.x + button.width / 2)
        expect(box.x).toBeGreaterThan(icon.x + icon.width)
        expect(box.x + box.width).toBeLessThanOrEqual(width)
      }
    })
  }

  test('shows the mark of the thresholds on a light phone', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize(phone)
    await mockFews(page)
    await mount(story)

    const dot = page.locator('header [data-mark]')
    await expect(dot).toBeVisible()
    const [text, background] = await dot.evaluate((element) => {
      const style = getComputedStyle(element)
      return [style.color, style.backgroundColor]
    })
    expect(text).not.toBe(background)
  })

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

for (const [color, rgb] of [
  ['#ffffff', 'rgb(255, 255, 255)'],
  ['#ffcc00', 'rgb(255, 204, 0)'],
  ['#ff8c00', 'rgb(255, 140, 0)'],
]) {
  test(`is readable on an app bar of ${color}`, async ({ mount, page }) => {
    await page.setViewportSize(desktop)
    // As a custom style sheet does. Constructed, as the policy of the page
    // does not allow a style element
    await page.addInitScript((bar) => {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(`:root { --weboc-app-bar-bg-color: ${bar} !important }`)
      document.adoptedStyleSheets = [sheet]
    }, color)
    const network = await mockFews(page)
    await mount(story)
    await expect(page.getByRole('banner')).toHaveCSS('background-color', rgb)
    await loseConnection(page, network)

    await expect(mark(page)).toHaveAccessibleName('No connection since 23:10')
    const content = mark(page).locator('[data-name="connection-mark-content"]')
    await expectNoViolations(page, 'header [data-testid=connection-mark]')
    // The pill has the colour of the text of the bar, and on it that of the bar
    await expect(content).toHaveCSS('color', rgb)
    await expect(content.locator('..')).not.toHaveCSS('background-color', rgb)
  })
}

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const viewport of [narrowest, phone, { width: 1024, height: 800 }]) {
    test(`a finger hits the mark and what is beside it at ${viewport.width} px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize(viewport)
      const network = await mockFews(page)
      await mount(story)
      await loseConnection(page, network)
      await expect(mark(page)).toBeInViewport({ ratio: 1 })

      const report = await measureTouchAreas(page.getByRole('banner'))
      const { small, overlaps, covered } = report
      expect({ small, overlaps, covered }).toEqual({
        small: [],
        overlaps: [],
        covered: [],
      })
      const { width, height } = report.areas.find(({ name }) =>
        name.startsWith('No connection'),
      )!
      expect(width).toBeGreaterThanOrEqual(43)
      expect(height).toBeGreaterThanOrEqual(43)
    })
  }
})

test.describe('the classic layout on a touch screen, in German', () => {
  test.use({ hasTouch: true, isMobile: true })

  // At 1150 px the rounded widths of the views differ by 1 px while all fits
  for (const width of [1024, 1150, 1180, 1366, 1920]) {
    test(`keeps the views clear of the mark at ${width} px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      // Before midnight in Amsterdam, so the mark says the date too
      const network = await mockFews(page, { now: '2026-12-29T22:59:30Z' })
      await mount(story, { layout: 'classic' })
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Inland – Map',
      )
      await page.getByTestId('german').dispatchEvent('click')
      await loseConnection(page, network)
      await expect(mark(page)).toHaveAccessibleName(/29 Dec/)

      const views = page.locator('.app-bar-node-controls')
      await expect
        .poll(() => views.evaluate((e) => e.scrollWidth - e.clientWidth))
        .toBeLessThanOrEqual(1)
      const left = (await mark(page).boundingBox())!.x
      for (const link of await views.getByRole('link').all()) {
        const box = (await link.boundingBox())!
        expect(box.x + box.width).toBeLessThanOrEqual(left)
      }
      const words = mark(page)
        .getByText(/^Keine Verbindung/)
        .first()
      // With room the whole text, else the icon only
      if (width === 1920) await expect(words).toBeVisible()
      await page.screenshot({ path: test.info().outputPath('bar.png') })
    })
  }
})
