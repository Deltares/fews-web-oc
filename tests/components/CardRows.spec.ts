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

test('fits a task run of the log on two lines in a narrow panel', async ({
  mount,
}) => {
  const component = await mount('logdisplay/TaskRunItem/Narrow')
  const times = component.getByTitle('T0: ')
  await expect(times).toHaveCount(2)
  // The day of T0 is only shown when it differs from that of the entry
  await expect(times.first()).not.toContainText('Jan')
  await expect(times.last()).toContainText('13 Jan')
  for (const time of await times.all()) {
    expect(await time.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    )
  }
  await expectSameRow(
    times.first(),
    component.getByRole('img', { name: 'Error' }).first(),
  )
})
