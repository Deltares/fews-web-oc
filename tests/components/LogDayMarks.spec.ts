import { expect, test, type Locator } from '@playwright/test'

for (const story of ['Display', 'SidePanel']) {
  test(`${story}: marks the days in the margin`, async ({ mount }) => {
    const component = await mount(`components/logdisplay/LogDayMarks/${story}`)
    const list = component.locator('[data-name="ui-virtual-list"]')
    const marks = component
      .getByRole('navigation', { name: 'Days and messages' })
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
  const marks = component.getByRole('navigation', { name: 'Days and messages' })
  const listBox = (await list.boundingBox())!
  expect((await marks.boundingBox())!.x).toBeCloseTo(listBox.x, 0)
})

const marksOf = (component: Locator) =>
  component
    .getByRole('navigation', { name: 'Days and messages' })
    .locator('[data-mark]')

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

    // A day has a thick line, a message a thin one
    await expect(marks.nth(2).locator('span')).toHaveCSS('height', '4px')
    await expect(marks.nth(3).locator('span')).toHaveCSS('height', '2px')
    await expect(marks.nth(3).locator('span')).toHaveCSS('opacity', '1')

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

test('focus moves to the nearest mark when its own goes', async ({
  mount,
  page,
}) => {
  const component = await mount(
    'components/logdisplay/LogDayMarks/RefreshSidePanel',
  )
  const marks = marksOf(component)
  await expect(marks).toHaveCount(9)
  await marks.nth(3).focus()
  await page.evaluate(() => window.acknowledgeErrors!())
  // Without moving the focus, as a press on the button would
  await component
    .getByRole('button', { name: 'Refresh' })
    .evaluate((button: HTMLElement) => button.click())
  // Without the errors of the run its mark and those of the other days go
  await expect(marks).toHaveCount(7)
  await expect(marks.nth(3)).toHaveAccessibleName(/^Mon,? 12 Jan ·/)
  await expect(marks.nth(3)).toBeFocused()
})

test('acknowledged messages are not marked', async ({ mount }) => {
  const component = await mount(
    'components/logdisplay/LogDayMarks/Acknowledged',
  )
  // Three days, and the one error that is not acknowledged
  await expect(marksOf(component)).toHaveCount(4)
  await expect(marksOf(component).first()).toHaveAccessibleName(
    /^Wed,? 14 Jan · 8 messages$/,
  )
  await expect.poll(() => widthsOf(component)).toEqual([8, 8, 20, 20])
})

/** The contrast that is drawn: with the opacity, and the tint of the card */
async function getContrast(icon: Locator): Promise<number> {
  const image = await icon.screenshot({ scale: 'css' })
  return icon.evaluate(async (_, base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes]))
    const { width, height } = bitmap
    const context = new OffscreenCanvas(width, height).getContext('2d')!
    context.drawImage(bitmap, 0, 0)
    const { data } = context.getImageData(0, 0, width, height)
    const luminances = Array.from({ length: width * height }, (_, i) => {
      const [r, g, b] = [...data.slice(4 * i, 4 * i + 3)].map((value) => {
        const part = value / 255
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    })
    return (Math.max(...luminances) + 0.05) / (Math.min(...luminances) + 0.05)
  }, image.toString('base64'))
}

for (const theme of ['light', 'dark']) {
  test(`the icon of an acknowledged message has contrast, ${theme}`, async ({
    mount,
  }) => {
    const component = await mount(
      'components/logdisplay/LogDayMarks/Acknowledged',
      { theme },
    )
    for (const level of ['Critical', 'Warning']) {
      const icon = component
        .locator('.log-message-card')
        .getByRole('img', { name: level })
        .first()
      await expect(icon).toBeVisible()
      const contrast = await getContrast(icon)
      expect(contrast).toBeGreaterThanOrEqual(3)
    }
  })
}
