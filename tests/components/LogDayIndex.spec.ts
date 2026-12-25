import { expect, test } from '@playwright/test'

const sidePanel = 'components/logdisplay/LogDayIndex/SidePanel'

for (const story of ['Display', 'SidePanel']) {
  test(`${story}: jumps to a day of the log`, async ({ mount, page }) => {
    const component = await mount(`components/logdisplay/LogDayIndex/${story}`)
    const days = component.getByRole('navigation', { name: 'Days' })
    await expect(days.getByRole('button')).toHaveCount(5)
    if (story === 'SidePanel') {
      const list = component.locator('[data-name="ui-virtual-list"]')
      const box = (await list.boundingBox())!
      await page.mouse.move(box.x + box.width - 5, box.y + 100)
    }
    const third = days.getByRole('button').nth(2)
    await expect(third).toHaveText(/12/)
    await third.click()
    await expect(third).toHaveAttribute('aria-current', 'true')
    await expect(
      component.getByText('12 Jan 2026', { exact: true }),
    ).toBeInViewport()
    // The last day is marked too, also when it can't reach the top
    await days.getByRole('button').last().click()
    await expect(
      component.getByText('10 Jan 2026', { exact: true }),
    ).toBeInViewport()
    await expect(days.locator('[aria-current]')).toHaveText(/10/)
  })
}

test('SidePanel: the days float and show at the scrollbar', async ({
  mount,
  page,
}) => {
  const component = await mount(sidePanel)
  const list = component.locator('[data-name="ui-virtual-list"]')
  const days = component.getByRole('navigation', { name: 'Days' })
  await expect(days.getByRole('button')).toHaveCount(5)
  await expect(days).toHaveCSS('opacity', '0')
  const box = (await list.boundingBox())!
  const strip = (await days.getByRole('list').boundingBox())!
  // Over the list, clear of the scrollbar
  expect(strip.x + strip.width).toBeLessThanOrEqual(box.x + box.width - 15)

  // Hidden, it leaves the hover and presses to the list below it
  await page.mouse.move(strip.x + 5, strip.y + 5)
  await expect(days).toHaveCSS('opacity', '0')

  await page.mouse.move(box.x + box.width - 5, box.y + 50)
  await expect(days).toHaveCSS('opacity', '1')
  await days.getByRole('button').nth(1).click()
  await expect(days).toHaveCSS('opacity', '1')
  // The focus of the press doesn't keep it open
  await page.mouse.move(box.x + 50, box.y + 50)
  await expect(days).toHaveCSS('opacity', '0')
})

test('SidePanel: the days show on keyboard focus', async ({ mount, page }) => {
  const component = await mount(sidePanel)
  const days = component.getByRole('navigation', { name: 'Days' })
  await expect(days.getByRole('button')).toHaveCount(5)
  await page.getByRole('button', { name: 'Refresh' }).focus()
  await page.keyboard.press('Shift+Tab')
  await expect(days.locator('button:focus')).toHaveCount(1)
  await expect(days).toHaveCSS('opacity', '1')
  await page.keyboard.press('Tab')
  await expect(days).toHaveCSS('opacity', '0')
})

test.describe('with a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('SidePanel: the days show while scrolling', async ({ mount }) => {
    const component = await mount(sidePanel)
    const days = component.getByRole('navigation', { name: 'Days' })
    await expect(days.getByRole('button')).toHaveCount(5)
    await expect(days).toHaveCSS('opacity', '0')
    await component
      .locator('[data-name="ui-virtual-list"]')
      .evaluate((el) => el.scrollTo(0, 600))
    await expect(days).toHaveCSS('opacity', '1')
    await expect(days).toHaveCSS('opacity', '0')
  })
})
