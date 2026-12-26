import { test, expect } from '@playwright/test'

const story = 'spatialdisplay/SpatialDisplayLegend/Layers'

test('gives each layer of a shared style its own unit, period and note', async ({
  mount,
  page,
}) => {
  const component = await mount(story, { layer: 'rain' })
  const legend = page.getByRole('figure', { name: 'Map legend' })
  const note = legend.getByText(/^Values above/)
  await expect(
    legend.getByTitle('Rain · sum over 1 d · mm', { exact: true }),
  ).toBeVisible()
  await expect(note).toHaveText('Values above 30 at this time')

  // A list of classes in another unit: nothing is said of where its sum starts
  // without a run, nor of values above its open highest class
  await component.update({ layer: 'snow' })
  await expect(
    legend.getByTitle('Snow depth · cm', { exact: true }),
  ).toBeVisible()
  await expect(note).toHaveCount(0)
  await expect(
    page.getByRole('img', { name: /^Highest value/ }),
  ).not.toHaveAccessibleName(/40/)

  await component.update({ layer: 'run' })
  await expect(
    legend.getByTitle('Run total · sum from 1 Mar 2025 ', { exact: false }),
  ).toHaveText(/· mm$/)

  await component.update({ layer: 'rain' })
  await expect(
    legend.getByTitle('Rain · sum over 1 d · mm', { exact: true }),
  ).toBeVisible()
  await expect(note).toHaveText('Values above 30 at this time')
})

test('says the age of a forecast in the legend when the slider cannot', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await mount(story, { layer: 'run' })
  await expect(page.getByTestId('data-info')).toHaveCount(0)
  await expect(page.getByRole('figure', { name: 'Map legend' })).toContainText(
    /Seasonal \(max 30\)\s+· \d+ d old/,
  )
})
