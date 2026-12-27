import { test, expect, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'

// The period and the FEWS time in the app bar, and what the menu says (R6)

const story = 'time-control/TimeControl/Header'
const longName = 'Hydrological year up to the newest forecast'

test.use({ timezoneId: 'Europe/Amsterdam' })
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T08:31:00Z') })
})

const activator = (page: Page) =>
  page.getByRole('button', { name: /^Time control/ })
const row = (page: Page, name: RegExp) =>
  page.getByRole('list', { name: 'Period' }).getByRole('button', { name })

test('the default shows only the time, with the dates in the menu', async ({
  mount,
  page,
}) => {
  await mount(story)
  await expect(activator(page)).toContainText('09:31 CET')
  await expect(page.locator('[data-name=time-control-period]')).toHaveCount(0)
  await activator(page).click()
  await expect(page.getByText('Period · For charts and tables')).toBeVisible()
  await expect(row(page, /^Default/)).toHaveText(
    /22\s?–\s?30 Dec on this display/,
  )
  await expect(row(page, /^Default/)).toHaveAttribute('aria-current', 'true')
  await expectNoViolations(page)
})

test('a preset stands before the time, with its true ends', async ({
  mount,
  page,
}) => {
  await mount(story, { preset: 'Last week' })
  const button = activator(page)
  await expect(button).toHaveAccessibleName(
    /Last week\s*\(20 Dec, 09:31 – now\).*09:31 CET/,
  )
  const period = (await button
    .locator('[data-name=time-control-period]')
    .boundingBox())!
  const clock = (await button
    .locator('[data-name=time-control-clock]')
    .boundingBox())!
  expect(period.x + period.width).toBeLessThanOrEqual(clock.x + 1)

  await button.hover()
  await expect(page.getByRole('tooltip')).toContainText(
    'Last week: 20 Dec, 09:31 – now',
  )
  await button.click()
  await expect(row(page, /^Last week/)).toContainText('20 Dec, 09:31 – now')
})

test('a preset past now shows both ends', async ({ mount, page }) => {
  await mount(story, { preset: 'Around now' })
  await activator(page).click()
  await expect(row(page, /^Around now/)).toContainText(
    /25 Dec 2026, 09:31\s?–\s?1 Jan 2027, 09:31/,
  )
})

test('a long name is cut, in full for screen readers and in the tooltip', async ({
  mount,
  page,
}) => {
  await mount(story, { preset: longName })
  const button = activator(page)
  await expect(button).toHaveAccessibleName(new RegExp(longName))
  const name = button.getByText(longName, { exact: true })
  const [shown, full] = await name.evaluate((element) => [
    element.clientWidth,
    element.scrollWidth,
  ])
  expect(shown).toBeLessThan(full)
  expect(shown).toBeLessThan(170)
  await expect(button).toContainText('09:31 CET')
  await button.hover()
  await expect(page.getByRole('tooltip')).toContainText(longName)
})

test('a fixed period says when now is not in it', async ({ mount, page }) => {
  await mount(story, { days: ['2026-05-03', '2026-05-22'] })
  const button = activator(page)
  await expect(button).toHaveAccessibleName(
    /3\s?–\s?22 May.*09:31 CET.*Now is not in this period/,
  )
  await expect(button.locator('.mdi-calendar-alert')).toBeVisible()
  await button.click()
  await expect(row(page, /^Custom/)).toContainText(/3\s?–\s?22 May · 20 days/)
})

test('a fixed period of another year has the year', async ({ mount, page }) => {
  await mount(story, { days: ['2025-05-03', '2025-05-22'] })
  await expect(activator(page)).toContainText(/3\s?–\s?22 May 2025/)
})

test('a fixed period with now in it has no warning', async ({
  mount,
  page,
}) => {
  await mount(story, { days: ['2026-12-20', '2026-12-31'] })
  await expect(activator(page).locator('.mdi-calendar-range')).toBeVisible()
  await expect(activator(page)).not.toContainText('Now is not')
})

for (const theme of ['light', 'dark']) {
  for (const barColor of ['#17294a', '#1867c0', '#ffcc00']) {
    test(`is dimmed where the period is not used, ${theme}, bar ${barColor}`, async ({
      mount,
      page,
    }) => {
      await mount(story, {
        preset: 'Last week',
        displays: [],
        theme,
        barColor,
      })
      const button = activator(page)
      await expect(button).toHaveAccessibleName(/Not used on this display/)
      await expect(
        button.locator('.time-control-status__period--unused'),
      ).toBeVisible()
      await expectNoViolations(page)
      await button.click()
      await expect(
        page.getByText('Period · Not used on this display'),
      ).toBeVisible()
      await expect(row(page, /^Default/)).toContainText('Set per display')
      await expectNoViolations(page)
    })
  }
}

test('Custom starts from the dates of the display, in one change', async ({
  mount,
  page,
}) => {
  await mount(story)
  const count = Number(await page.getByTestId('selections').textContent())
  await activator(page).click()
  await row(page, /^Custom/).click()
  await expect(page.getByTestId('selected')).toHaveText(
    'custom 2026-12-22 2026-12-30',
  )
  await expect(row(page, /^Custom/)).toHaveAttribute('aria-current', 'true')
  await expect(page.getByTestId('selections')).toHaveText(String(count + 1))

  await row(page, /^Default/).click()
  await expect(page.getByTestId('selected')).toHaveText(/^default/)
  await expect(page.locator('[data-name=time-control-period]')).toHaveCount(0)
})

test('Custom is not active before it has dates', async ({ mount, page }) => {
  await mount(story, {
    displays: [
      [-5, 3],
      [-1, 1],
    ],
  })
  await activator(page).click()
  await expect(row(page, /^Default/)).toContainText('Set per display')
  await row(page, /^Custom/).click()
  await expect(row(page, /^Custom/)).toContainText(
    'Choose the first and the last day',
  )
  await expect(row(page, /^Custom/)).not.toHaveAttribute('aria-current', 'true')
  await expect(row(page, /^Default/)).toHaveAttribute('aria-current', 'true')
  await expect(page.getByTestId('selected')).toHaveText(/^default/)

  await page.getByRole('radio', { name: 'Months' }).click()
  const cells = page.getByRole('grid', { name: 'Period' }).getByRole('button')
  await cells.nth(0).click()
  await cells.nth(2).click()
  await expect(row(page, /^Custom/)).toHaveAttribute('aria-current', 'true')
})

test('says that FEWS runs at another time', async ({ mount, page }) => {
  await mount(story, { offsetMinutes: -365 * 24 * 60 })
  const button = activator(page)
  await expect(button).toContainText('FEWS time')
  await expect(button).toContainText('27 Dec 2025, 09:31 CET')
  await button.hover()
  await expect(page.getByRole('tooltip')).toContainText(
    'FEWS runs at another time than this computer',
  )
})

test('ignores a difference of a few minutes', async ({ mount, page }) => {
  await mount(story, { offsetMinutes: 4 })
  await expect(activator(page)).toContainText('09:35 CET')
  await expect(activator(page)).not.toContainText('FEWS time')
})

test('the time goes on after a failed synchronisation', async ({
  mount,
  page,
}) => {
  await mount(story, { failedMinutes: 3 })
  const button = activator(page)
  await expect(button).toHaveAccessibleName(
    /09:31 CET.*Not synchronised since 09:28/,
  )
  await expect(button.locator('.mdi-sync-alert')).toBeVisible()
  await page.clock.runFor(60_000)
  await expect(button).toContainText('09:32 CET')
  await button.hover()
  await expect(page.getByRole('tooltip')).toContainText(
    'Not synchronised since 09:28',
  )
})

test('has dashes only when FEWS never answered', async ({ mount, page }) => {
  await mount(story, { isUnanswered: true })
  await expect(activator(page)).toContainText('--:--')
  await expect(activator(page).locator('.mdi-sync-alert')).toBeVisible()
})

test('is translated', async ({ mount, page }) => {
  await mount(story, { preset: 'Last week', displays: [], locale: 'de' })
  await page.getByRole('button', { name: /^Zeitsteuerung/ }).click()
  await expect(
    page.getByText('Zeitraum · Auf diesem Display nicht verwendet'),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: /^Last week 20. Dez., 09:31 – jetzt/ }),
  ).toBeVisible()
})

for (const [name, props] of Object.entries({
  'a long name': { preset: longName },
  'another date': { preset: longName, offsetMinutes: -365 * 24 * 60 },
})) {
  test(`the menu on phones shows the period, ${name}`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await mount(story, { ...props, isPhone: true })
    await page.getByRole('button', { name: 'More', exact: true }).click()
    const item = page.getByRole('menuitem', { name: /^Time control/ })
    await expect(item).toContainText(longName)
    await expect(item).toContainText('09:31 CET')
    if ('offsetMinutes' in props) {
      await expect(item.getByText('FEWS time')).toBeInViewport()
    }
    expect(
      await page
        .getByRole('menu')
        .evaluate((menu) => menu.scrollWidth - menu.clientWidth),
    ).toBe(0)
    await expectNoViolations(page)
    await item.click()
    await expect(
      page.getByRole('dialog', { name: 'Time control' }),
    ).toBeVisible()
  })
}

for (const width of [390, 768, 1280]) {
  test(`the open menu explains the marks at the time, ${width}px`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await mount(story, {
      offsetMinutes: -365 * 24 * 60,
      failedMinutes: 3,
      isPhone: width < 640,
    })
    if (width < 640) {
      await page.getByRole('button', { name: 'More', exact: true }).click()
      await page.getByRole('menuitem', { name: /^Time control/ }).click()
    } else {
      await activator(page).click()
    }
    const dialog = page.getByRole('dialog', { name: 'Time control' })
    for (const text of [
      'FEWS runs at another time than this computer',
      'Not synchronised since 09:28',
    ]) {
      await expect(dialog.getByText(text, { exact: true })).toBeInViewport()
    }
    await expectNoViolations(page)
  })
}

test('the open menu has no notices without a mark', async ({ mount, page }) => {
  await mount(story)
  await activator(page).click()
  await expect(row(page, /^Default/)).toBeVisible()
  await expect(page.locator('[data-name=time-control-notices]')).toHaveCount(0)
})

test('a preset without an end does not say that it ends now', async ({
  mount,
  page,
}) => {
  await mount(story, { preset: 'From last week' })
  await expect(activator(page)).toHaveAccessibleName(/\(from 20 Dec, 09:31\)/)
  await activator(page).click()
  await expect(row(page, /^From last week/)).toContainText('from 20 Dec, 09:31')
})
