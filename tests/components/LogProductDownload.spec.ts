import { test, expect } from '@playwright/test'

test('log levels toggle independently', async ({ mount }) => {
  const component = await mount('logdisplay/LogLevelFilter/Multiple')
  await component.getByText('Warning').click()
  await expect(component.locator('output')).toHaveText('INFO,WARN')
  await component.getByText('Information').click()
  await expect(component.locator('output')).toHaveText('WARN')
})

test('sort, group and search product attributes', async ({ mount, page }) => {
  const component = await mount('products/ProductsBrowserTable/Reports')
  await component.getByRole('button', { name: 'Name', exact: true }).click()
  await expect(component.getByRole('cell').first()).toHaveText('Forecast.png')
  await component.getByRole('combobox', { name: 'Group by' }).click()
  await page.getByRole('option', { name: 'Author' }).click()
  await component.getByRole('button', { name: 'Author Alex (2)' }).click()
  await expect(component.getByText('Summary.pdf')).toBeVisible()
  await component.getByPlaceholder('Search').fill('forecast')
  await expect(component.getByText('Summary.pdf')).toHaveCount(0)
  await expect(component.getByText('Forecast.png')).toBeVisible()
})

test('metadata download excludes CSV and supports changing format and cancelling', async ({
  mount,
  page,
}) => {
  await page.route('**/test-fews/**', (route) => {
    if (/systemtime/i.test(route.request().url()))
      return route.fulfill({ body: '2026-01-01T10:00:00Z' })
    return route.fulfill({ json: { permissions: [] } })
  })
  await mount('download/TimeSeriesFileDownloadComponent/Metadata')
  const dialog = page.getByRole('dialog')
  const fileType = dialog.getByRole('combobox', { name: 'File type' })
  await expect(fileType).toContainText('json')
  await fileType.click()
  await expect(
    page.getByRole('option', { name: 'csv', exact: true }),
  ).toBeDisabled()
  await page.getByRole('option', { name: 'xml', exact: true }).click()
  await expect(fileType).toContainText('xml')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
})
