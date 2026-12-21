import { test, expect } from '@playwright/test'

test('combines categories and individual statuses, then clears the filter', async ({
  mount,
  page,
}) => {
  const component = await mount('tasks/TaskFilters/Status')
  const statuses = component.getByTestId('statuses')
  const initial = await statuses.innerText()
  const trigger = component.getByRole('button', { name: 'Status', exact: true })
  await trigger.press('Enter')
  await page.getByRole('button', { name: 'Pending' }).click()
  await expect(statuses).toHaveText('pending')
  await page.getByRole('checkbox', { name: 'Running' }).click()
  await expect(statuses).toHaveText('pending, running')
  await expect(page.getByRole('button', { name: 'Running' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await component.getByRole('button', { name: 'Clear Status filter' }).click()
  await expect(statuses).toHaveText(initial)
})
