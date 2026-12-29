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
    // On a line of its own, as it does not fit after the title
    /Seasonal \(max 30\)\s+T0 .+ · \d+ d/,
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

const answerWith = (page: Page, mode: string) =>
  page.evaluate((mode) => Object.assign(window, { storyLegend: mode }), mode)

test('shows no colours of another range than the map has', async ({
  mount,
  page,
}) => {
  await mount(story, { layer: 'rain' })
  const legend = page.getByRole('figure', { name: 'Map legend' })
  const note = legend.getByText(/^Values above/)
  await expect(note).toBeVisible()
  const size = await legend.boundingBox()

  await answerWith(page, 'slow')
  await setRange(page, 'rain', 0, 35)
  // Unseen, at the same size
  await expect(note).toBeHidden()
  await expect(legend.getByTitle(/^Rain/)).toBeVisible()
  expect(await legend.boundingBox()).toEqual(size)

  await page.evaluate(() =>
    (window as unknown as { storyAnswer: () => void }).storyAnswer(),
  )
  await expect(note).toHaveText('Values above 35 at this time')
})

test('says that the legend of a range did not load, and tries again', async ({
  mount,
  page,
}) => {
  await mount(story, { layer: 'rain' })
  const legend = page.getByRole('figure', { name: 'Map legend' })
  await expect(legend.getByText(/^Values above/)).toBeVisible()

  await answerWith(page, 'failing')
  await setRange(page, 'rain', 0, 35)
  await expect(legend.getByText('Legend not loaded')).toBeVisible()
  await expect(legend.getByText(/^Values above/)).toHaveCount(0)

  await answerWith(page, '')
  await legend.getByRole('button', { name: 'Retry' }).focus()
  await page.keyboard.press('Enter')
  await expect(legend.getByText('Legend not loaded')).toHaveCount(0)
  await expect(legend.getByText(/^Values above 35/)).toBeVisible()
  // The keyboard goes on at the map, not at the top of the page
  await expect(page.getByRole('region', { name: 'Map' })).toBeFocused()
})

test('says that the legend did not load after a switch of units', async ({
  mount,
  page,
}) => {
  await mount(story, { layer: 'rain' })
  const legend = page.getByRole('figure', { name: 'Map legend' })
  await expect(legend.getByText(/^Values above/)).toBeVisible()

  await answerWith(page, 'none')
  await page.evaluate(() => {
    const { storySettings } = window as unknown as {
      storySettings: { useDisplayUnits: boolean }
    }
    storySettings.useDisplayUnits = !storySettings.useDisplayUnits
  })
  await expect(legend.getByText('Legend not loaded')).toBeVisible()
  await expect(legend).toContainText('Rain · sum over 1 d')

  // It stays there while it is asked again, and when that fails
  const retry = legend.getByRole('button', { name: 'Retry' })
  await retry.click()
  await expect(retry).toBeVisible()

  await answerWith(page, '')
  await retry.focus()
  await page.keyboard.press('Enter')
  await expect(legend.getByText('Legend not loaded')).toHaveCount(0)
  await expect(legend.getByText(/^Values above 30/)).toBeVisible()
  await expect(page.getByRole('region', { name: 'Map' })).toBeFocused()
})

// The map of a phone, with its controls in either form
for (const phoneControls of ['button', 'row']) {
  test(`${phoneControls}: legend and time bar fit a phone`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await mount('spatialdisplay/SpatialDisplay/Phone', {
      density: 'touch',
      phoneControls,
    })
    const legend = page.getByRole('figure', { name: 'Map legend' })
    await expect(legend).toBeVisible()
    const plate = (await legend.boundingBox())!
    const bar = (await page.locator('.datetime-slider').boundingBox())!
    expect(plate.x + plate.width).toBeLessThanOrEqual(390)
    expect(plate.y + plate.height).toBeLessThanOrEqual(bar.y + 1)
    for (const name of ['Previous time step', 'Play', 'Next time step']) {
      await expect(
        page.getByRole('button', { name, exact: true }),
      ).toBeInViewport({ ratio: 1 })
    }
    await page.waitForTimeout(800)
    await page.screenshot({
      path: test.info().outputPath(`phone-${phoneControls}.png`),
    })
  })
}

test('says that the threshold icons do not follow a chosen run', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 700 })
  const older = { layer: 'rain', taskRunId: 'older' }
  const component = await mount(story, { ...older, crossed: true })
  const run = page.getByTestId('legend-run')
  await expect(run).toContainText('Non-current · T0 1 Mar 2025 00:00')
  await expect(run).toContainText('Icons do not follow this run')

  // Without a crossed level there is no icon that could mislead
  await component.update({ ...older, crossed: false })
  await expect(run).toContainText('Non-current')
  await expect(run).not.toContainText('Icons do not follow')

  // Nor is there anything to say with the current run
  await mount(story, { layer: 'rain', crossed: true, key: 1 })
  await expect(page.getByRole('figure', { name: 'Map legend' })).toContainText(
    'Warning level',
  )
  await expect(run).toHaveCount(0)
})
