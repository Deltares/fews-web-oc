import { test, expect } from '@playwright/test'

test('deletes a log message only after confirmation', async ({
  mount,
  page,
}) => {
  const component = await mount('logdisplay/LogMessageItem/OwnMessage')
  const actions = component.getByRole('button', { name: 'Log actions' })
  const dialog = page.getByRole('dialog', { name: 'Delete message' })
  const askDelete = async () => {
    await actions.click()
    await page.getByRole('menuitem', { name: 'Delete message' }).click()
    await expect(dialog).toContainText('Water levels are rising upstream.')
  }

  await askDelete()
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(component.locator('output')).toBeEmpty()
  await expect(actions).toBeFocused()

  await askDelete()
  // Hover darkens the error fill under the text, which stays as it is
  const destructive = dialog.getByRole('button', { name: 'Delete' })
  await expect(destructive).toHaveCSS('background-color', 'rgb(176, 0, 32)')
  await destructive.hover()
  // 6% black over #b00020
  await expect(destructive).toHaveCSS(
    'background-color',
    /^color\(srgb 0\.6487\d* 0 0\.1179\d*\)$/,
  )
  await expect(destructive).toHaveCSS('filter', 'brightness(1)')
  await expect(destructive).toHaveCSS('color', 'rgb(255, 255, 255)')
  await destructive.click()
  await expect(dialog).toHaveCount(0)
  await expect(component.locator('output')).toHaveText('log-1')
})

test('disseminates a log message only after confirmation', async ({
  mount,
  page,
}) => {
  const component = await mount('logdisplay/LogMessageItem/OwnMessage')
  const dialog = page.getByRole('dialog', { name: 'Send by mail' })
  const choose = async () => {
    await component.getByRole('button', { name: 'Log actions' }).press('Enter')
    await page.getByRole('menuitem', { name: 'Send by mail' }).press('Enter')
  }

  await choose()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(component.locator('output')).toBeEmpty()

  await choose()
  await dialog.getByRole('button', { name: 'Confirm' }).click()
  await expect(component.locator('output')).toHaveText('disseminated mail')
})

test('deletes a product only after confirmation', async ({ mount, page }) => {
  let deletions = 0
  await page.route('**/archive/products/attributes*', (route) => {
    deletions++
    return route.fulfill({ json: {} })
  })
  const component = await mount('products/ProductsBrowserTable/Reports')
  const row = component.getByRole('row', { name: 'Summary.pdf' })
  const dialog = page.getByRole('dialog', { name: 'Delete product' })

  await row.hover()
  await row.getByRole('button', { name: 'Delete product' }).click()
  await expect(dialog).toContainText('Summary.pdf')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  expect(deletions).toBe(0)

  await row.hover()
  await row.getByRole('button', { name: 'Delete product' }).click()
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(dialog).toHaveCount(0)
  await expect.poll(() => deletions).toBe(1)
})
