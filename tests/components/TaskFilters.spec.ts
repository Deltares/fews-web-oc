import { test, expect } from '@playwright/test'

test('toggles a category and single statuses, then clears the filter', async ({
  mount,
  page,
}) => {
  const component = await mount('tasks/TaskFilters/Status')
  const statuses = component.getByTestId('statuses')
  const initial = await statuses.innerText()
  const trigger = component.getByRole('combobox', { name: 'Status' })
  const badge = trigger.locator('[data-name="filter-count"]')
  const width = (await trigger.boundingBox())?.width
  await trigger.press('Enter')
  await page.getByRole('option', { name: 'Select all' }).click()
  await expect(statuses).toHaveText('')
  await page.getByRole('option', { name: 'Pending' }).click()
  await expect(statuses).toHaveText('pending')
  const failed = page
    .getByRole('group', { name: 'Failed' })
    .locator('[data-slot="select-select-all"]')
  await failed.click()
  await expect(failed).toHaveAttribute('aria-checked', 'true')
  await expect(statuses).toContainText('terminated')
  await expect(
    page.getByRole('option', { name: 'Select all' }),
  ).toHaveAttribute('aria-checked', 'mixed')
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await expect(badge).toBeVisible()
  await expect(badge).toContainText('4')
  expect((await trigger.boundingBox())?.width).toBe(width)
  await trigger.press('Enter')
  await expect(page.getByText('Filter by Status')).toBeVisible()
  await page.getByRole('option', { name: 'Select all' }).click()
  const cleared = await statuses.innerText()
  expect(cleared.split(', ').toSorted()).toEqual(initial.split(', ').toSorted())
  await page.keyboard.press('Escape')
  await expect(badge).toBeHidden()
  expect((await trigger.boundingBox())?.width).toBe(width)
})
