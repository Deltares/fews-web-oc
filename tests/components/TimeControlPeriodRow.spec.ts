/** Typing a period and stepping through time in the time menu (#1286) */
import { expect, test, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'time-control/TimeControl/Header'
/** Longer than the pause after the last step */
const PAUSE = 700

test.use({ timezoneId: 'Europe/Amsterdam' })
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T08:31:00Z') })
})

const row = (page: Page) => page.getByRole('form', { name: 'Type a period' })
const field = (page: Page, name: 'From' | 'Until') =>
  row(page).getByRole('group', { name: new RegExp(`^${name}, `) })
const button = (page: Page, name: string) =>
  row(page).getByRole('button', { name, exact: true })
const custom = (page: Page) =>
  page.getByRole('list', { name: 'Period' }).getByRole('button', {
    name: /^Custom/,
  })
const activator = (page: Page) =>
  page.getByRole('button', { name: /^Time control/ })
const applied = (page: Page) => page.getByTestId('window')

/** What a field shows, as `20122026 1400` */
async function text(page: Page, name: 'From' | 'Until') {
  const parts = await field(page, name)
    .getByRole('spinbutton')
    .evaluateAll((inputs) =>
      inputs.map((input) => (input as HTMLInputElement).value),
    )
  return `${parts.slice(0, 3).join('')} ${parts.slice(3).join('')}`
}

async function type(page: Page, name: 'From' | 'Until', digits: string) {
  await field(page, name).getByRole('spinbutton').first().focus()
  await page.keyboard.type(digits)
}

type Mount = (story: string, props: object) => Promise<unknown>
async function open(page: Page, mount: Mount, props: object = {}) {
  await mount(story, props)
  const selections = page.getByTestId('selections')
  await expect(selections).toHaveText(/\d/)
  const before = Number(await selections.textContent())
  await activator(page).click()
  await expect(row(page)).toBeVisible()
  return {
    /** How many times the displays load another period */
    expectLoads: (count: number) =>
      expect(selections).toHaveText(String(before + count)),
  }
}

test('has the period in use, with the zone once', async ({ mount, page }) => {
  await open(page, mount)
  // That of the display
  expect(await text(page, 'From')).toBe('22122026 0931')
  expect(await text(page, 'Until')).toBe('30122026 0931')
  await expect(row(page).getByText('CET', { exact: true })).toHaveCount(1)
  await expect(field(page, 'From')).toHaveAccessibleName('From, CET')

  await page.getByRole('button', { name: /^Last week/ }).click()
  expect(await text(page, 'From')).toBe('20122026 0931')
  expect(await text(page, 'Until')).toBe('27122026 0931')
  // It moves on with the time
  await page.clock.runFor(65_000)
  await expectNoViolations(page)
})

test('typing loads nothing until Enter', async ({ mount, page }) => {
  const { expectLoads } = await open(page, mount, { preset: 'Last week' })
  await type(page, 'From', '201220261400')
  await type(page, 'Until', '201220262000')
  await page.clock.runFor(120_000)
  await expectLoads(0)
  expect(await text(page, 'From')).toBe('20122026 1400')
  await expect(activator(page)).toContainText('Last week')

  await page.keyboard.press('Enter')
  await expectLoads(1)
  await expect(applied(page)).toHaveText(
    '2026-12-20T13:00:00.000Z 2026-12-20T19:00:00.000Z',
  )
  await expect(custom(page)).toHaveAttribute('aria-current', 'true')
  await expect(custom(page)).toContainText('6 hours')
  // It is fixed now
  await expect(activator(page)).toContainText(/20 Dec, 14:00\s?–\s?20:00/)
  await expect(
    field(page, 'Until').getByRole('spinbutton', { name: 'minute' }),
  ).toBeFocused()
})

test('Apply applies whole days as the calendar does', async ({
  mount,
  page,
}) => {
  const { expectLoads } = await open(page, mount)
  await type(page, 'From', '030520260000')
  await type(page, 'Until', '230520260000')
  await button(page, 'Apply').click()
  await expectLoads(1)
  await expect(page.getByTestId('selected')).toHaveText(
    'custom 2026-05-03 2026-05-22',
  )
  await expect(row(page).getByText('CEST', { exact: true })).toHaveCount(1)
})

test('says what is wrong at the field, and keeps the period', async ({
  mount,
  page,
}) => {
  const { expectLoads } = await open(page, mount, { preset: 'Last week' })
  const hour = field(page, 'From').getByRole('spinbutton', { name: 'hour' })
  await hour.focus()
  await page.keyboard.press('Delete')
  await expect(row(page).getByText('Enter a date and time')).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(field(page, 'From')).toHaveAccessibleDescription(
    'Enter a date and time',
  )
  await expect(field(page, 'Until')).toHaveAccessibleDescription('')
  await expect(hour).toBeFocused()
  await expect(row(page).getByRole('status')).toHaveText(
    'From: Enter a date and time',
  )
  await page.keyboard.type('10')
  await expect(row(page).getByText('Enter a date and time')).toHaveCount(0)

  await type(page, 'Until', '19122026')
  await expect(field(page, 'Until')).toHaveAccessibleDescription(
    'The end must be after the start',
  )
  await expectNoViolations(page)
  await button(page, 'Apply').click()
  const firstPart = field(page, 'Until').getByRole('spinbutton').first()
  await expect(firstPart).toBeFocused()
  await button(page, 'Next period').click()
  await expect(firstPart).toBeFocused()
  await expect(row(page).getByRole('status')).toHaveText(
    'Until: The end must be after the start',
  )
  await page.clock.runFor(PAUSE)
  await expectLoads(0)
  await expect(activator(page)).toContainText('Last week')

  // Another choice takes the place of what was typed
  await page.getByRole('button', { name: /^Last week/ }).click()
  expect(await text(page, 'Until')).toBe('27122026 0931')
  await expect(field(page, 'Until')).toHaveAccessibleDescription('')
})

test('several steps load once, and fix a moving period', async ({
  mount,
  page,
}) => {
  const { expectLoads } = await open(page, mount, { preset: 'Last week' })
  const previous = button(page, 'Previous period')
  for (let step = 0; step < 3; step++) {
    await previous.click()
    await page.clock.runFor(200)
  }
  expect(await text(page, 'From')).toBe('29112026 0931')
  const calendar = page.locator('[data-name=ui-period-picker]')
  await expect(calendar).toContainText('December 2026')
  await expect(row(page).getByRole('status')).toContainText('29 Nov 2026')
  await expectLoads(0)
  await page.clock.runFor(PAUSE)
  await expectLoads(1)
  await expect(previous).toBeFocused()
  await expect(applied(page)).toHaveText(
    '2026-11-29T08:31:00.000Z 2026-12-06T08:31:00.000Z',
  )
  await expect(activator(page)).toContainText('29 Nov, 09:31')
  await expect(activator(page)).toHaveAccessibleName(/Now is not in this per/)
  await expect(custom(page)).toHaveAttribute('aria-current', 'true')

  // The calendar goes along
  await previous.click()
  await page.clock.runFor(PAUSE)
  await expectLoads(2)
  await expect(calendar).toContainText('November 2026')
  await expect(calendar.locator('[data-range-start]')).toHaveText('22')
  await expect(calendar.locator('[data-range-end]')).toHaveText('29')

  // A step that has not loaded yet is a choice, also when the menu closes
  await button(page, 'Next period').click()
  await page.keyboard.press('Escape')
  await page.clock.runFor(300)
  await expectLoads(3)
  await expect(applied(page)).toHaveText(/^2026-11-29T08:31/)
})

test('typing after a step waits for Enter', async ({ mount, page }) => {
  const { expectLoads } = await open(page, mount, { preset: 'Last week' })
  await button(page, 'Previous period').click()
  await type(page, 'From', '12')
  await page.clock.runFor(PAUSE)
  await expectLoads(0)
  await page.keyboard.press('Enter')
  await expectLoads(1)
  await expect(applied(page)).toHaveText(/^2026-12-12T08:31/)
})

test('a preset in place of a step that has not loaded', async ({
  mount,
  page,
}) => {
  const { expectLoads } = await open(page, mount)
  await button(page, 'Previous period').click()
  await page.getByRole('button', { name: /^Last week/ }).click()
  await page.clock.runFor(PAUSE)
  await expectLoads(1)
  await expect(page.getByTestId('selected')).toHaveText(/^Last week/)
})

test('a calendar month steps by a month, over summer time', async ({
  mount,
  page,
}) => {
  await open(page, mount, { days: ['2026-02-01', '2026-02-28'] })
  await button(page, 'Next period').click()
  await expect(row(page).getByText('CET – CEST')).toBeVisible()
  await expect(field(page, 'Until')).toHaveAccessibleName('Until, CEST')
  await page.clock.runFor(PAUSE)
  await expect(page.getByTestId('selected')).toHaveText(
    'custom 2026-03-01 2026-03-31',
  )
})

test('says that summer time skips a time', async ({ mount, page }) => {
  const { expectLoads } = await open(page, mount)
  await type(page, 'From', '290320260230')
  await page.keyboard.press('Enter')
  await expect(field(page, 'From')).toHaveAccessibleDescription(
    'The clock skips this time, as summer time starts',
  )
  await expectLoads(0)
})

test.describe('in a zone with half hours', () => {
  test.use({ timezoneId: 'Asia/Kolkata' })
  test('types and names the zone', async ({ mount, page }) => {
    await open(page, mount)
    await expect(field(page, 'From')).toHaveAccessibleName('From, GMT+5:30')
    await type(page, 'From', '201220261400')
    await type(page, 'Until', '201220262000')
    await page.keyboard.press('Enter')
    await expect(applied(page)).toHaveText(
      '2026-12-20T08:30:00.000Z 2026-12-20T14:30:00.000Z',
    )
  })
})

test('a preset without an end ends with the display', async ({
  mount,
  page,
}) => {
  await open(page, mount, { preset: 'From last week' })
  expect(await text(page, 'From')).toBe('20122026 0931')
  expect(await text(page, 'Until')).toBe('30122026 0931')
  await custom(page).click()
  await expect(page.getByTestId('selected')).toHaveText(
    'custom 2026-12-20 2026-12-30',
  )
})

test('a preset without an end ends today when no display is known', async ({
  mount,
  page,
}) => {
  await open(page, mount, { preset: 'From last week', displays: [] })
  await button(page, 'Apply').click()
  await expect(field(page, 'Until')).toHaveAccessibleDescription(
    'Enter a date and time',
  )
  await custom(page).click()
  await expect(page.getByTestId('selected')).toHaveText(
    'custom 2026-12-20 2026-12-27',
  )
})

test('the menu opens at the chosen entry, with the fields before it', async ({
  mount,
  page,
}) => {
  await open(page, mount, { preset: 'Last week' })
  await expect(page.getByRole('button', { name: /^Last week/ })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(button(page, 'Apply')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(button(page, 'Next period')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('ArrowUp')
  expect(await text(page, 'Until')).toBe('27122026 0932')
})

for (const locale of ['en-GB', 'de']) {
  test(`is one row on a wide screen, ${locale}`, async ({ mount, page }) => {
    await mount(story, { locale, days: ['2026-03-01', '2026-03-31'] })
    await page.getByRole('button', { name: /^(Time c|Zeits)/ }).click()
    const form = page.locator('[data-name=time-control-period-row]')
    const box = (await form.boundingBox())!
    expect(box.height).toBeLessThan(60)
    expect(await form.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  })
}

test.describe('on a phone', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 800 },
  })
  test('stands under each other, with room to touch', async ({
    mount,
    page,
  }) => {
    await mount(story, { preset: 'Last week', isPhone: true })
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('menuitem', { name: /^Time control/ }).click()
    const from = page.getByLabel('From, CET')
    const to = page.getByLabel('Until, CET')
    await expect(from).toHaveValue('2026-12-20T09:31')
    const [a, b] = [(await from.boundingBox())!, (await to.boundingBox())!]
    expect(b.y).toBeGreaterThanOrEqual(a.y + a.height)
    const dialog = page.getByRole('dialog', { name: 'Time control' })
    expect(
      await dialog.evaluate((el) =>
        [el, ...el.querySelectorAll('*')].some(
          (child) =>
            child.scrollWidth > child.clientWidth + 1 &&
            ['auto', 'scroll'].includes(getComputedStyle(child).overflowX),
        ),
      ),
    ).toBe(false)
    for (const name of ['Previous period', 'Next period', 'Apply']) {
      const box = (await button(page, name).boundingBox())!
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    }
    await expectNoViolations(page)
    await to.fill('2026-12-19T10:00')
    await button(page, 'Apply').click()
    await expect(to).toHaveAccessibleDescription(
      'The end must be after the start',
    )
    await to.fill('2026-12-21T10:00')
    await button(page, 'Apply').click()
    await expect(applied(page)).toHaveText(
      '2026-12-20T08:31:00.000Z 2026-12-21T09:00:00.000Z',
    )
  })
})

for (const preset of ['Last week', '']) {
  test(`Apply without a change keeps ${preset || 'the default'}`, async ({
    mount,
    page,
  }) => {
    const { expectLoads } = await open(page, mount, { preset })
    await button(page, 'Apply').click()
    await type(page, 'From', preset ? '20122026' : '22122026')
    await page.keyboard.press('Enter')
    await expectLoads(0)
    await expect(page.getByTestId('selected')).toHaveText(
      preset ? /^Last week/ : /^default/,
    )
  })
}

test('Custom starts from a step that waits', async ({ mount, page }) => {
  const { expectLoads } = await open(page, mount, { preset: 'Last week' })
  await button(page, 'Previous period').click()
  await custom(page).click()
  await expectLoads(1)
  await expect(applied(page)).toHaveText(
    '2026-12-13T08:31:00.000Z 2026-12-20T08:31:00.000Z',
  )
  await page.clock.runFor(PAUSE)
  await expectLoads(1)
})

test('Custom starts from the typed dates, or says what is wrong', async ({
  mount,
  page,
}) => {
  const { expectLoads } = await open(page, mount, { preset: 'Last week' })
  await type(page, 'From', '29122026')
  await custom(page).click()
  await expectLoads(0)
  await expect(field(page, 'Until')).toHaveAccessibleDescription(
    'The end must be after the start',
  )
  await expect(activator(page)).toContainText('Last week')
  await type(page, 'From', '22122026')
  await custom(page).click()
  await expectLoads(1)
  await expect(applied(page)).toHaveText(
    '2026-12-22T08:31:00.000Z 2026-12-27T08:31:00.000Z',
  )
})

test('a step wins from a chart that gives back its period', async ({
  mount,
  page,
}) => {
  await open(page, mount, { preset: 'Last week', isExtended: true })
  // 27 days, those of the chart
  await button(page, 'Previous period').click()
  await page.getByRole('button', { name: 'Other node' }).click()
  await page.clock.runFor(PAUSE)
  await expect(page.getByTestId('selected')).toHaveText(
    'custom 2026-11-04 2026-11-30',
  )
})

test.describe('with two long zone names', () => {
  test.use({ timezoneId: 'Australia/Lord_Howe' })
  for (const [locale, width] of [
    ['en-GB', 1280],
    ['de', 1280],
    ['de', 610],
  ] as const) {
    test(`shows the whole dates, ${locale}, ${width}px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      await mount(story, { locale, days: ['2027-10-01', '2027-10-31'] })
      await page.getByRole('button', { name: /(Time control|Zeits)/ }).click()
      const form = page.locator('[data-name=time-control-period-row]')
      await expect(form).toContainText('GMT+10:30 – GMT+11')
      const cut = await form.evaluate((element) =>
        [
          element,
          ...element.querySelectorAll(
            '[data-name=ui-date-input], [role=group]',
          ),
        ].map((part) => part.scrollWidth - part.clientWidth),
      )
      expect(cut).toEqual([0, 0, 0, 0, 0])
      if (width > 1000) {
        expect((await form.boundingBox())!.height).toBeLessThan(60)
      }
    })
  }
})
