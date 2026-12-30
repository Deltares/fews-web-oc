import { expect, test, type Locator } from '@playwright/test'

for (const story of ['Display', 'SidePanel']) {
  test(`${story}: marks the days in the margin`, async ({ mount }) => {
    const component = await mount(`components/logdisplay/LogDayMarks/${story}`)
    const list = component.locator('[data-name="ui-virtual-list"]')
    const marks = component
      .getByRole('navigation', { name: 'Days' })
      .locator('[data-mark]')
    await expect(marks).toHaveCount(5)

    await marks.nth(2).hover()
    await expect(
      component.locator('[data-name="ui-scroll-marks-label"]'),
    ).toHaveText(/^Mon,? 12 Jan.*8 messages$/)
    await marks.nth(2).click()
    await expect(
      list.getByText('12 Jan 2026', { exact: true }),
    ).toBeInViewport()

    // To the very end, though rows there turn out higher than estimated
    await marks.last().click()
    await expect(
      list.getByText('10 Jan 2026', { exact: true }),
    ).toBeInViewport()
    await expect
      .poll(() =>
        list.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop),
      )
      .toBeLessThan(6)
  })
}

test('Display: the logs are at most 1100px wide', async ({ mount, page }) => {
  await page.setViewportSize({ width: 1700, height: 800 })
  const component = await mount('components/logdisplay/LogDayMarks/Display')
  const rows = component.locator('[data-name="ui-virtual-list"] > *')
  await expect(rows).toHaveCSS('width', '1100px')
  // The marks stay at the edge of the list
  const list = component.locator('[data-name="ui-virtual-list"]')
  const marks = component.getByRole('navigation', { name: 'Days' })
  const listBox = (await list.boundingBox())!
  expect((await marks.boundingBox())!.x).toBeCloseTo(listBox.x, 0)
})

const marksOf = (component: Locator) =>
  component.getByRole('navigation', { name: 'Days' }).locator('[data-mark]')

const widthsOf = (component: Locator) =>
  marksOf(component)
    .locator('span')
    .evaluateAll((lines) =>
      lines.map((line) => line.getBoundingClientRect().width),
    )

for (const story of ['Levels', 'LevelsSidePanel']) {
  test(`${story}: marks critical and warning messages`, async ({ mount }) => {
    const component = await mount(`components/logdisplay/LogDayMarks/${story}`)
    const list = component.locator('[data-name="ui-virtual-list"]')
    const marks = marksOf(component)
    // Five days, and a run of rows in four of them
    await expect(marks).toHaveCount(9)
    await expect(marks.nth(2)).toHaveAccessibleName(
      /^Tue,? 13 Jan · 2 errors, 8 messages$/,
    )
    await expect(marks.nth(3)).toHaveAccessibleName(
      /^Tue,? 13 Jan 11:56 · 2 errors$/,
    )
    // Longer for an error than for a warning, so not only the colour tells
    await expect
      .poll(() => widthsOf(component))
      .toEqual([14, 14, 20, 20, 20, 20, 14, 14, 8])

    // The mark of the folded run goes to its row, not to the start of the day
    await marks.nth(3).click()
    const run = list.locator('[data-index]', { hasText: '11:56' }).first()
    await expect
      .poll(async () => {
        const top = (await list.boundingBox())!.y
        return Math.abs((await run.boundingBox())!.y - top)
      })
      .toBeLessThan(6)
    await expect(marks.nth(3)).toHaveAttribute('aria-current', 'true')
  })
}

test('the marks follow the level filter', async ({ mount }) => {
  const component = await mount(
    'components/logdisplay/LogDayMarks/LevelsSidePanel',
  )
  await expect(marksOf(component)).toHaveCount(9)
  const levels = component.getByRole('group', { name: 'Log levels' })
  await levels.getByRole('button', { name: 'Error' }).click()
  // The days of the errors keep no mark for a place
  await expect(marksOf(component)).toHaveCount(7)
  await expect
    .poll(() => widthsOf(component))
    .toEqual([14, 14, 8, 8, 14, 14, 8])
})

test('one day with an error has marks, next to none without', async ({
  mount,
}) => {
  const component = await mount('components/logdisplay/LogDayMarks/OneDay')
  await expect(marksOf(component)).toHaveCount(2)
  await expect(marksOf(component).nth(1)).toHaveAccessibleName(/ · 1 error$/)
})

test('forced colours still show the marks', async ({ mount, page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  const component = await mount(
    'components/logdisplay/LogDayMarks/LevelsSidePanel',
  )
  // The colour of the text, not that of the surface
  await expect(marksOf(component).locator('span').first()).toHaveCSS(
    'background-color',
    'rgb(0, 0, 0)',
  )
})
