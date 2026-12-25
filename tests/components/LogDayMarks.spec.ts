import { expect, test } from '@playwright/test'

for (const story of ['Display', 'SidePanel']) {
  test(`${story}: marks the days on the scrollbar`, async ({ mount }) => {
    const component = await mount(`components/logdisplay/LogDayMarks/${story}`)
    const list = component.locator('[data-name="ui-virtual-list"]')
    const marks = component
      .getByRole('navigation', { name: 'Days' })
      .getByRole('button')
    await expect(marks).toHaveCount(5)

    await marks.nth(2).hover()
    await expect(
      component.locator('[data-name="ui-scroll-marks-label"]'),
    ).toHaveText(/12 Jan 2026/)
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
