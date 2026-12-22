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
    await page.getByText('Delete message', { exact: true }).click()
    await expect(dialog).toContainText('Water levels are rising upstream.')
  }

  await askDelete()
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(component.locator('output')).toBeEmpty()
  await expect(actions).toBeFocused()

  await askDelete()
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(component.locator('output')).toHaveText('log-1')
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
