import { test, expect } from '@playwright/test'

const story = 'wms/panel/SpatialDisplayShortcuts/Default'

test('E focuses the ensemble members and the arrow keys select one', async ({
  mount,
  page,
}) => {
  await mount(story)
  const selection = page.locator('[data-test-id="selection"]')
  await page.getByRole('button', { name: 'Focus target' }).focus()

  await page.keyboard.press('e')
  const active = page.locator('button[data-is-active="true"]').nth(1)
  await expect(active).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(selection).toHaveText('1h #1')
  // The grid has 10 columns
  await page.keyboard.press('ArrowDown')
  await expect(selection).toHaveText('1h #11')
})

test('A focuses the aggregations and the arrow keys select one', async ({
  mount,
  page,
}) => {
  await mount(story)
  const selection = page.locator('[data-test-id="selection"]')
  await page.getByRole('button', { name: 'Focus target' }).focus()

  await page.keyboard.press('a')
  await page.keyboard.press('ArrowRight')
  await expect(selection).toHaveText('3h #0')
})

for (const key of ['a', 'e']) {
  test(`Escape closes the hint, then leaves the extension (${key})`, async ({
    mount,
    page,
  }) => {
    await mount(story)
    await page.getByRole('button', { name: 'Focus target' }).focus()
    await page.keyboard.press(key)
    const focusInside = () =>
      page.evaluate(() =>
        Array.from(document.querySelectorAll('fieldset')).some((fieldset) =>
          fieldset.contains(document.activeElement),
        ),
      )
    expect(await focusInside()).toBe(true)

    // The first Escape goes to the open tooltip (WCAG 1.4.13)
    await page.keyboard.press('Escape')
    expect(await focusInside()).toBe(true)
    await page.keyboard.press('Escape')
    await expect.poll(focusInside).toBe(false)
  })
}

test('A and E do nothing while single key shortcuts are off', async ({
  mount,
  page,
}) => {
  await mount(story, { singleKeyShortcuts: false })
  const target = page.getByRole('button', { name: 'Focus target' })
  await target.focus()
  await page.keyboard.press('e')
  await page.keyboard.press('a')
  await expect(target).toBeFocused()
})
