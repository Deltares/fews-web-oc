import { test, expect } from '@playwright/test'

test('mobile navigation retains teleported content after Escape and resize', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const component = await mount('layouts/NavigationDrawer/Navigation')
  const toggle = component.getByRole('button', { name: 'Toggle navigation' })
  await component.getByText('Inspect controls').click()
  await expect(component.locator('output')).toContainText('Toggle navigation')
  const nav = page.getByRole('navigation', { name: 'Main navigation' })
  await expect(nav).toBeHidden()
  await toggle.click()
  const filter = nav.getByRole('textbox', { name: 'Filter nodes' })
  await filter.fill('River')
  await page.keyboard.press('Escape')
  await expect(nav).toBeHidden()
  await toggle.click()
  await expect(filter).toHaveValue('River')
  await page.setViewportSize({ width: 1024, height: 768 })
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(filter).toHaveValue('River')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(nav).toBeHidden()
  await toggle.click()
  await expect(filter).toHaveValue('River')
})
