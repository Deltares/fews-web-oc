import { test, expect, type Locator } from '@playwright/test'

async function expectSameRow(first: Locator, second: Locator) {
  const a = (await first.boundingBox())!
  const b = (await second.boundingBox())!
  expect(b.x).toBeGreaterThan(a.x)
  expect(
    Math.abs(a.y + a.height / 2 - (b.y + b.height / 2)),
  ).toBeLessThanOrEqual(4)
}

test('shows the disclaimer button next to its checkbox', async ({ mount }) => {
  const component = await mount(
    'download/DownloadDisclaimerAcceptance/Configured',
  )
  await expectSameRow(
    component.getByRole('checkbox'),
    component.getByRole('button'),
  )
})

test('shows the task run status, title and button on one row', async ({
  mount,
}) => {
  const component = await mount('logdisplay/TaskRunItem/Collapsed')
  const row = component.locator('[data-name="ui-card"] [data-name="ui-card"]')
  await expectSameRow(
    row.locator('[data-name="ui-icon"]').first(),
    row.getByRole('button').last(),
  )
})
