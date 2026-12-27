import { test, expect } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'timeseries/TimeSeriesSplit/Split'

test.beforeEach(({ page }) =>
  page.setViewportSize({ width: 1000, height: 600 }),
)

for (const [width, both] of [
  ['840px', true],
  ['839px', false],
] as const) {
  test(`${width} has room for ${both ? 'both' : 'one'}`, async ({ mount }) => {
    const component = await mount(story, { width })
    await expect(component.getByTestId('window')).toBeVisible()
    await expect(component.getByTestId('display')).toBeVisible({
      visible: both,
    })
    await expect(
      component.getByRole('button', { name: 'Map', exact: true }),
    ).toHaveCount(both ? 0 : 1)
  })
}

test('a narrow split goes to the map and back, with the keyboard', async ({
  mount,
  page,
}) => {
  const component = await mount(story)
  const display = component.getByTestId('display')
  const map = component.getByRole('button', { name: 'Map', exact: true })
  const back = component.getByRole('button', {
    name: 'Time series',
    exact: true,
  })
  await expect(display).toBeHidden()
  // Hidden, the charts in the window do not use the period of the header
  const periodUsed = component.getByTestId('period-used')
  await expect(periodUsed).toHaveText('true')

  await map.press('Enter')
  await expect(periodUsed).toHaveText('false')
  await expect(display).toBeVisible()
  await expect(back).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(display).toBeHidden()
  await expect(periodUsed).toHaveText('true')
  await expect(component.getByTestId('window')).toHaveText('Series of Weir')
  await expect(map).toBeFocused()
})

test('another selection and a closed window show the time series again', async ({
  mount,
}) => {
  const component = await mount(story)
  const map = component.getByRole('button', { name: 'Map', exact: true })
  const back = component.getByRole('button', {
    name: 'Time series',
    exact: true,
  })
  await map.click()
  await expect(back).toBeVisible()
  await component.getByRole('button', { name: 'Select Lock' }).click()
  await expect(back).toHaveCount(0)
  await expect(component.getByTestId('window')).toHaveText('Series of Lock')

  await component.getByRole('button', { name: 'Close time series' }).click()
  await expect(component.getByTestId('display')).toBeVisible()
  await expect(back).toHaveCount(0)
})

test('other displays than a map have a general name', async ({ mount }) => {
  const component = await mount(story, { isMap: false })
  await component.getByRole('button', { name: 'Display', exact: true }).click()
  await expect(component.getByTestId('display')).toBeVisible()
})

test('has no accessibility violations', async ({ mount, page }) => {
  await mount('timeseries/TimeSeriesSplit/Matrix')
  await expectNoViolations(page)
  for (const button of await page
    .getByRole('button', { name: 'Map', exact: true })
    .all())
    await button.click()
  await expectNoViolations(page)
})
