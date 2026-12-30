import { expect, test } from '@playwright/test'

const story = 'logdisplay/LogDayMarks/Display'

test('the log filters take their width beside the messages on a desktop', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 800 })
  await mount(story)
  const drawer = page.locator('[data-name="ui-navigation-drawer"]')
  await expect.poll(async () => (await drawer.boundingBox())!.width).toBe(350)
  await expect(
    drawer.getByRole('combobox', { name: 'Levels' }),
  ).toBeInViewport()

  await page.getByRole('button', { name: 'Hide filters' }).click()
  await expect.poll(async () => (await drawer.boundingBox())!.width).toBe(0)
})

test('the log filters lie over the messages on a phone', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await mount(story)
  const drawer = page.getByRole('dialog', { name: 'Log filters' })
  await expect(drawer).toHaveCount(0)
  await page.getByRole('button', { name: 'Show filters' }).click()
  await expect.poll(async () => (await drawer.boundingBox())!.width).toBe(334)
})
