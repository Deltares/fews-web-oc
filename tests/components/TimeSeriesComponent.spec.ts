import { test, expect } from '@playwright/test'

test('the question about unsaved table edits can be answered when the chart is in a hidden panel', async ({
  mount,
  page,
}) => {
  await page.route('**/test-fews/**', (route) => route.fulfill({ json: {} }))
  const component = await mount('timeseries/TimeSeriesComponent/HiddenOnPage')
  const goAway = component.getByRole('button', { name: 'Go away' })
  const dialog = page.getByRole('dialog').filter({ hasText: 'Unsaved Changes' })
  await expect(component.getByTestId('panel')).toBeVisible()
  // The chart is loaded
  await expect(component.locator('[data-name="ui-window"]')).toBeAttached()
  await component.getByRole('button', { name: 'Edit' }).click()
  // In sight the question is there, as it always was
  await goAway.click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()

  await component.getByRole('button', { name: 'Hide panel' }).click()
  await expect(component.getByTestId('panel')).toBeHidden()

  // The user stays: everything as it was
  await goAway.click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Other page')).toHaveCount(0)

  // Still unsaved: asked again, and the user leaves
  await goAway.click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Leave' }).click()
  await expect(page.getByText('Other page')).toBeVisible()
  await expect(goAway).toBeEnabled()
})
