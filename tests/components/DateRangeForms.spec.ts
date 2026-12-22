import { test, expect } from '@playwright/test'

test('the grid download needs a valid period', async ({ mount, page }) => {
  await page.route('**/data-usage-agreement.txt', (route) =>
    route.fulfill({ status: 404 }),
  )
  await mount('map/NetCdfDownloadForm/FullGrid')
  const dialog = page.getByRole('dialog')
  const download = dialog.getByRole('button', { name: 'Download', exact: true })
  await expect(dialog.getByText('Period')).toBeVisible()
  await expect(download).toBeEnabled()

  await dialog
    .getByRole('group', { name: 'End date and time' })
    .getByRole('spinbutton', { name: /year/i })
    .press('Backspace')
  await expect(dialog.getByText('Enter a start and an end')).toBeVisible()
  await expect(download).toBeDisabled()
})

test('the analysis period is picked in one calendar', async ({
  mount,
  page,
}) => {
  const component = await mount('analysis/AnalysisDateRange/Default')
  await component.getByRole('button').first().click()
  const popover = page.getByRole('dialog', { name: 'Date range' })
  await popover.getByRole('button', { name: 'Open calendar' }).click()
  await page.locator('[data-value="2026-01-12"]').click()
  await expect(component.locator('output')).toHaveText('2026-01-05..2026-01-09')
  await page.locator('[data-value="2026-01-20"]').click()
  await expect(component.locator('output')).toHaveText('2026-01-12..2026-01-20')
  await expect(popover).toBeVisible()
})
