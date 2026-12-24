import { expect, test } from '@playwright/test'

test('keeps the footer below the list without a notice', async ({
  mount,
  page,
}) => {
  await mount('components/sidepanel/TaskOverviewSidePanel/Empty')
  const panel = (await page.getByTestId('panel').boundingBox())!
  const footer = page.getByRole('button', { name: 'Refresh' })
  await expect(page.getByText('No tasks available')).toBeVisible()
  const box = (await footer.boundingBox())!
  const list = (await page.getByText('No tasks available').boundingBox())!
  expect(box.y).toBeGreaterThan(list.y + list.height)
  expect(panel.y + panel.height - (box.y + box.height)).toBeLessThan(12)
})
