import { test, expect } from '@playwright/test'

test('opens with ? and lists the shortcuts by group', async ({
  mount,
  page,
}) => {
  await mount('dialog/KeyboardShortcutsDialog/Default')
  await page.getByRole('button', { name: 'Focus target' }).focus()
  await page.keyboard.press('?')

  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Anywhere' })).toBeVisible()
  await expect(dialog.getByText('Search', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Show keyboard shortcuts')).toBeVisible()
  await expect(
    dialog.getByRole('heading', { name: 'Search dialog' }),
  ).toBeVisible()
  await expect(dialog.getByText('Save the column')).toBeVisible()
  // Alternatives are separate keys
  const navigate = dialog
    .locator('div')
    .filter({ has: page.getByText('Move through the results') })
    .last()
  await expect(navigate.locator('kbd')).toHaveCount(2)
})

test('opens from a menu', async ({ mount, page }) => {
  await mount('dialog/KeyboardShortcutsDialog/Default')
  await page.getByRole('button', { name: 'Help' }).click()
  await page.getByRole('menuitem', { name: 'Keyboard shortcuts' }).click()
  await expect(
    page.getByRole('dialog', { name: 'Keyboard shortcuts' }),
  ).toBeVisible()
})

test('ignores ? while single key shortcuts are off', async ({
  mount,
  page,
}) => {
  await mount('dialog/KeyboardShortcutsDialog/Default', {
    singleKeyShortcuts: false,
  })
  await page.getByRole('button', { name: 'Focus target' }).focus()
  await page.keyboard.press('?')
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
  await expect(dialog).toBeHidden()

  await page.getByRole('button', { name: 'Help' }).click()
  await page.getByRole('menuitem', { name: 'Keyboard shortcuts' }).click()
  await expect(
    dialog.locator('dt').filter({ hasText: 'Show keyboard shortcuts' }),
  ).toContainText('turned off in the settings')
  await expect(
    dialog.locator('dt').filter({ hasText: /^\s*Search\s*$/ }),
  ).toBeVisible()
})

test('shows the shortcuts on the page until a key is pressed', async ({
  mount,
  page,
}) => {
  await mount('dialog/KeyboardShortcutsDialog/Default')
  await page.getByRole('button', { name: 'Focus target' }).focus()
  await page.keyboard.press('?')
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
  await dialog.getByRole('button', { name: 'Show on page' }).click()
  await expect(dialog).toBeHidden()

  const badge = page.locator('[data-name="shortcut-badge"]')
  await expect(badge).toHaveText(/K/)
  await expect(badge).toHaveAttribute('aria-hidden', 'true')
  // Over the top end corner of the Search button
  const button = await page
    .getByRole('button', { name: 'Search' })
    .boundingBox()
  const box = await badge.boundingBox()
  expect(box!.x).toBeGreaterThan(button!.x)
  expect(box!.y).toBeLessThan(button!.y + 4)
  await expect(page.getByRole('status')).toContainText(
    'Shortcuts are shown on the page',
  )

  // The shortcut that ends the hints still runs
  await page.keyboard.press('ControlOrMeta+k')
  await expect(badge).toBeHidden()
  await expect(page.getByRole('status')).toBeEmpty()
  await expect(page.locator('[data-test-id="searches"]')).toHaveText('1')
})

test('hides the shortcuts on the page with a click', async ({
  mount,
  page,
}) => {
  await mount('dialog/KeyboardShortcutsDialog/Default')
  await page.getByRole('button', { name: 'Help' }).click()
  await page.getByRole('menuitem', { name: 'Keyboard shortcuts' }).click()
  await page.getByRole('button', { name: 'Show on page' }).click()
  const badge = page.locator('[data-name="shortcut-badge"]')
  await expect(badge).toBeVisible()
  await page.mouse.click(5, 300)
  await expect(badge).toBeHidden()
})
