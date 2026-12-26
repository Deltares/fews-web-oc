import { test, expect, type Page } from '@playwright/test'
import type { ColourScalesStore } from '@/stores/colourScales'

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

const requests = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { storyRequests: string[] }).storyRequests,
  )

/** As the colour panel does it, in the store of the map */
const setRange = (page: Page, layer: string, min: number, max: number) =>
  page.evaluate(
    ([id, min, max]) =>
      (
        window as unknown as { storyStore: ColourScalesStore }
      ).storyStore.setRange(id as string, { min: +min, max: +max }),
    [`${layer}|seasonal`, min, max],
  )

test('shows the legend of the range that the map is drawn with', async ({
  mount,
  page,
}) => {
  const component = await mount(story, { layer: 'rain' })
  const legend = page.getByRole('figure', { name: 'Map legend' })
  await expect(legend).toContainText('Rain')
  await setRange(page, 'rain', 0, 60)
  await expect(legend).toContainText('60')

  // A layer that is opened later with the same range
  await component.update({ layer: 'run' })
  await expect(legend).toContainText('Run total')
  await expect(legend).toContainText('60')
  expect(await requests(page)).toContain('run 0,60')

  // And back, after the range changed meanwhile
  await setRange(page, 'run', 0, 80)
  await component.update({ layer: 'rain' })
  await expect(legend).toContainText('80')
  expect(await requests(page)).toContain('rain 0,80')
})

test('puts the date on the start of a sum in a picture for a report', async ({
  mount,
  page,
}) => {
  await mount(story, { layer: 'run', report: true })
  await expect(
    page.getByTitle(/^Run total · sum from 1 Mar 2025 \d\d:\d\d · mm$/),
  ).toBeVisible()
})
