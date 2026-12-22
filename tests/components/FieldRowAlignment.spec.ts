import { test, expect, type Locator } from '@playwright/test'

/** The distance between the vertical centres of two elements. */
async function offCentre(a: Locator, b: Locator) {
  const [first, second] = [(await a.boundingBox())!, (await b.boundingBox())!]
  return Math.abs(first.y + first.height / 2 - (second.y + second.height / 2))
}

test('collection buttons line up with the select', async ({ mount }) => {
  const component = await mount('analysis/AnalysisPropUpdates/Collections')
  const select = component.getByRole('combobox', { name: 'Collection' })
  for (const name of ['New Collection', /^Delete Collection/])
    expect(
      await offCentre(select, component.getByRole('button', { name })),
    ).toBeLessThanOrEqual(1)
})

test('chart editor buttons line up with the fields', async ({
  mount,
  page,
}) => {
  await mount('analysis/AnalysisPropUpdates/ChartEdit')
  const select = page.getByRole('combobox', { name: 'Line Style' }).first()
  for (const name of ['Line color', 'Marker style'])
    expect(
      await offCentre(select, page.getByRole('button', { name }).first()),
    ).toBeLessThanOrEqual(1)
})

test('the favorite star lines up with the select', async ({ mount }) => {
  const component = await mount('user-settings/UserSettings/Rows')
  expect(
    await offCentre(
      component.getByRole('combobox', { name: 'Density' }),
      component.getByRole('button', { name: /Density/ }),
    ),
  ).toBeLessThanOrEqual(1)
})
