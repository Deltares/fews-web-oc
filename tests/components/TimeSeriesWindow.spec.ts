import { test, expect } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'timeseries/TimeSeriesWindow/Toolbar'

test('the panels are one radio group, with the unavailable panel disabled', async ({
  mount,
  page,
}) => {
  const component = await mount(story)
  const group = component.getByRole('radiogroup', { name: 'Display' })
  await expect(group.getByRole('radio')).toHaveCount(4)
  await expect(group.getByRole('radio', { name: 'Information' })).toBeChecked()
  await expect(
    group.getByRole('radio', { name: 'Vertical profile' }),
  ).toBeDisabled()

  await group.getByRole('radio', { name: 'Table' }).click()
  await expect(group.getByRole('radio', { name: 'Table' })).toBeChecked()
  // Skips the disabled vertical profile
  await page.keyboard.press('ArrowLeft')
  await expect(group.getByRole('radio', { name: 'Chart' })).toBeChecked()
  await expect(group.getByRole('radio', { checked: true })).toHaveCount(1)
})

test('a divider separates the panels from the title', async ({ mount }) => {
  const component = await mount(story)
  const divider = component.locator('[data-name="ui-divider"]')
  await expect(divider).toBeVisible()
  const group = (await component.getByRole('radiogroup').boundingBox())!
  const line = (await divider.boundingBox())!
  const title = (await component.getByText('Water level Lobith').boundingBox())!
  expect(line.x).toBeGreaterThan(group.x + group.width)
  expect(line.x).toBeLessThan(title.x)
})

test('without a choice of panels there is only the title', async ({
  mount,
}) => {
  const component = await mount(story, { onlyInformation: true })
  await expect(component.getByText('Water level Lobith')).toBeVisible()
  await expect(component.getByRole('radiogroup')).toHaveCount(0)
  await expect(component.locator('[data-name="ui-divider"]')).toHaveCount(0)
})

test('a long title is cut off and keeps the actions in the window', async ({
  mount,
}) => {
  const component = await mount(story, {
    width: '360px',
    title: 'Water level Lobith, all ensemble members of the medium-range run',
  })
  const bar = (await component
    .locator('[data-name="ui-toolbar"]')
    .boundingBox())!
  const actions = (await component
    .getByRole('button', { name: 'Download time series' })
    .boundingBox())!
  expect(actions.x + actions.width).toBeLessThanOrEqual(bar.x + bar.width)
  await expect(component.getByRole('radio')).toHaveCount(4)
})

for (const theme of ['light', 'dark']) {
  for (const density of ['compact', 'touch']) {
    test(`has no accessibility violations, ${theme} ${density}`, async ({
      mount,
      page,
    }) => {
      const component = await mount(story, { theme, density })
      await expect(component.getByRole('radiogroup')).toBeVisible()
      await expectNoViolations(page)
    })
  }
}
