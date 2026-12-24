import { expect, test, type Page } from '@playwright/test'

async function mount(
  page: Page,
  story: string,
  props: Record<string, unknown> = {},
) {
  await page.goto('')
  await page.waitForFunction(() => 'mount' in window)
  await page.evaluate(
    async (params) => {
      const gallery = window as Window & {
        mount: (params: object) => Promise<void>
      }
      await gallery.mount(params)
    },
    { story: `wms/MapLegend/${story}`, props },
  )
}

/** The plate, the scale bar, the map and the parts of the legend */
async function measure(page: Page) {
  return page.getByTestId('map').evaluate((map) => {
    const rect = (element: Element) => element.getBoundingClientRect().toJSON()
    const plate = map.querySelector('.colourbar-container')!
    const bar = map.querySelector('.map__colour-bar-fill')
    return {
      map: rect(map),
      plate: rect(plate),
      scale: rect(map.querySelector('[data-testid="scale"]')!),
      barWidth: bar ? rect(bar).width : 0,
      labels: [...plate.querySelectorAll('svg text')].map((label) => ({
        ...rect(label),
        text: label.textContent!.trim(),
      })),
      overflowing: [...plate.querySelectorAll('p, .legend-label')].some(
        (element) => element.scrollWidth > element.clientWidth + 1,
      ),
    }
  })
}

const stories = ['Gradient', 'LongLabels', 'Classes']

for (const density of ['compact', 'touch']) {
  for (const width of [240, 280, 320, 390, 640]) {
    test(`legend fits a ${width}px map, ${density}`, async ({ page }) => {
      for (const story of stories) {
        await mount(page, story, { width, density })
        await expect(page.locator('.colourbar-container')).toBeVisible()
        // The size of the map and the controls is followed asynchronously
        await expect(async () => {
          const { map, plate, scale, labels, overflowing } = await measure(page)
          expect(plate.left).toBeGreaterThanOrEqual(map.left)
          expect(plate.right).toBeLessThanOrEqual(map.right)
          expect(
            plate.right <= scale.left || plate.bottom <= scale.top,
            `${story}: plate and scale bar overlap`,
          ).toBe(true)
          expect(overflowing).toBe(false)
          for (const [i, label] of labels.entries()) {
            expect(label.left).toBeGreaterThanOrEqual(plate.left)
            expect(label.right).toBeLessThanOrEqual(plate.right)
            if (i > 0) expect(label.left).toBeGreaterThan(labels[i - 1].right)
          }
        }).toPass()
      }
    })
  }
}

test('the bar follows the width of the map', async ({ page }) => {
  await mount(page, 'Gradient', { width: 640 })
  await expect.poll(async () => (await measure(page)).barWidth).toBe(250)
  await mount(page, 'Gradient', { width: 320 })
  await expect
    .poll(async () => (await measure(page)).barWidth)
    .toBeLessThan(200)
  const { barWidth, labels } = await measure(page)
  expect(barWidth).toBeGreaterThanOrEqual(130)
  expect(labels[0].text).toBe('0')
  expect(labels.at(-1)!.text).toBe('2')
})

test('the lowest and highest value stay with long labels', async ({ page }) => {
  await mount(page, 'LongLabels', { width: 240 })
  await expect
    .poll(async () => (await measure(page)).barWidth)
    .toBeLessThan(250)
  const { labels } = await measure(page)
  expect(labels[0].text).toBe('0.00001')
  expect(labels.at(-1)!.text).toBe('0.002')
  expect(labels.length).toBeLessThan(8)
})

test('the legend and its bar have a name, and no data shows nothing', async ({
  page,
}) => {
  await mount(page, 'Gradient')
  await expect(page.getByRole('group', { name: 'Map legend' })).toBeVisible()
  await expect(
    page.getByRole('img', { name: 'Currents [m/s]: 0 – 2' }),
  ).toBeVisible()
  await mount(page, 'NoData')
  await expect(page.getByTestId('map')).toBeVisible()
  await expect(page.locator('.colourbar-container')).toHaveCount(0)
})
