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

// The value sets and locators of tests/e2e/map/legend.spec.ts, which needs a
// server
const valueSets = [
  '0 12 24 36 48 60',
  '0 6.173 12.347 18.52 24.693 30.867',
  '0 20 40 60.001 80.001 100.001',
  '0 2 10 20 30 50',
  '0 4 20 40 60 100',
  '20 23.2 36 52 68 100',
]

for (const density of ['compact', 'comfortable']) {
  test(`all values show at full width, ${density}`, async ({ page }) => {
    for (const set of valueSets) {
      const values = set.split(' ')
      await mount(page, 'Values', {
        density,
        title: 'Regular scale [m/s]',
        values: values.map(Number),
      })
      const legend = page.getByRole('group', { name: 'Map legend' })
      await expect(legend).toContainText('Regular scale [m/s]')
      await expect(legend.getByRole('img').locator('text')).toHaveText(values)
      await expect.poll(async () => (await measure(page)).barWidth).toBe(250)
    }
  })
}

test('very long end labels stay on a narrow map', async ({ page }) => {
  await mount(page, 'NoisyValues', { width: 240, density: 'touch' })
  await expect(async () => {
    const { map, plate, labels } = await measure(page)
    expect(plate.right).toBeLessThanOrEqual(map.right)
    expect(labels[0].left).toBeGreaterThanOrEqual(plate.left)
    expect(labels[1].left).toBeGreaterThan(labels[0].right)
    expect(labels[1].right).toBeLessThanOrEqual(plate.right)
  }).toPass()
  await expect(
    page.getByRole('img', {
      name: 'Depth [m]: 0.10000000000000003 – 123456789',
    }),
  ).toBeVisible()
})

test('a repeated value is a hard step and shows once', async ({ page }) => {
  await mount(page, 'Steps')
  const bar = page.getByRole('img')
  await expect(bar.locator('text')).toHaveText(['0', '1', '2'])
  const offsets = await bar
    .locator('stop')
    .evaluateAll((stops) => stops.map((stop) => stop.getAttribute('offset')))
  expect(offsets).toEqual(['0', '0.5', '0.5', '1'])
})

for (const density of ['compact', 'touch']) {
  for (const width of [240, 280, 320]) {
    test(`legend stays clear of the elevation slider, ${width}px ${density}`, async ({
      page,
    }) => {
      for (const story of ['Gradient', 'Long', 'Classes']) {
        await mount(page, `${story}WithElevation`, { width, density })
        await expect(page.locator('.colourbar-container')).toBeVisible()
        await expect(async () => {
          const boxes = await page.getByTestId('map').evaluate((map) => {
            const rect = (element: Element) =>
              element.getBoundingClientRect().toJSON()
            const slider = map.querySelector('.elevation-slider')!
            return {
              map: rect(map),
              plate: rect(map.querySelector('.colourbar-container')!),
              // The track with its value, which sticks out to the left
              parts: [
                slider,
                slider.querySelector('.elevation-slider__tooltip')!,
              ].map(rect),
            }
          })
          for (const part of boxes.parts) {
            const { plate } = boxes
            expect(
              plate.right <= part.left ||
                plate.left >= part.right ||
                plate.bottom <= part.top ||
                plate.top >= part.bottom,
              `${story}: the legend is under the elevation slider`,
            ).toBe(true)
            expect(part.top).toBeGreaterThanOrEqual(boxes.map.top)
          }
        }).toPass({ timeout: 5000 })
      }
    })
  }
}
