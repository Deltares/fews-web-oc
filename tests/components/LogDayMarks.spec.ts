import { expect, test } from '@playwright/test'

for (const story of ['Display', 'SidePanel']) {
  test(`${story}: marks the days on the scrollbar`, async ({ mount }) => {
    const component = await mount(`components/logdisplay/LogDayMarks/${story}`)
    const list = component.locator('[data-name="ui-virtual-list"]')
    const marks = component
      .getByRole('navigation', { name: 'Days' })
      .getByRole('button')
    await expect(marks).toHaveCount(4)

    await marks.nth(1).hover()
    await expect(
      component.locator('[data-name="ui-scroll-marks-label"]'),
    ).toHaveText(/^Mon,? 12 Jan.* · 8 logs$/)
    await marks.nth(1).click()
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
  // The marks stay at the edge, on the scrollbar
  const list = component.locator('[data-name="ui-virtual-list"]')
  const mark = component.getByRole('navigation', { name: 'Days' })
  const listBox = (await list.boundingBox())!
  const markBox = (await mark.boundingBox())!
  expect(markBox.x + markBox.width).toBeCloseTo(listBox.x + listBox.width, 0)
})
