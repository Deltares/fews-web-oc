import { expect, test, type Page } from '@playwright/test'
import { expectLegend } from '../e2e/utils/mapLegend'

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
      overflowing: [
        ...plate.querySelectorAll('figcaption, .legend-label'),
      ].some((element) => element.scrollWidth > element.clientWidth + 1),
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
  const legend = page.getByRole('figure', { name: 'Map legend' })
  await expect(legend).toBeVisible()
  // Nothing to scroll in a legend that fits
  expect(await legend.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(
    0,
  )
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
      const legend = page.getByRole('figure', { name: 'Map legend' })
      await expect(legend).toContainText('Regular scale [m/s]')
      await expect(legend.getByRole('img').locator('text')).toHaveText(values)
      await expect.poll(async () => (await measure(page)).barWidth).toBe(250)
    }
  })
}

// Scales with 11 values, of which the server legends may have this many, and
// what tests/e2e/map/legend.spec.ts expects of them
const elevenValues = [
  ['0 6 12 18 24 30 36 42 48 54 60', '0 12 24 36 48 60'],
  [
    '0 3.087 6.173 9.26 12.347 15.433 18.52 21.607 24.693 27.78 30.867',
    '0 6.173 12.347 18.52 24.693 30.867',
  ],
  [
    '0 10 20 30 40 50.001 60.001 70.001 80.001 90.001 100.001',
    '0 20 40 60.001 80.001 100.001',
  ],
  ['0 1 2 5 10 15 20 25 30 40 50', '0 2 10 20 30 50'],
  ['0 2 4 10 20 30 40 50 60 80 100', '0 4 20 40 60 100'],
  ['20 21.6 23.2 28 36 44 52 60 68 84 100', '20 23.2 36 52 68 100'],
]

for (const density of ['compact', 'comfortable']) {
  test(`scales with 11 values pass the e2e check, ${density}`, async ({
    page,
  }) => {
    for (const [values, expected] of elevenValues) {
      await mount(page, 'Values', {
        density,
        title: 'Regular scale [m/s]',
        values: values.split(' ').map(Number),
      })
      await expectLegend(page, expected.split(' '), 'Regular scale [m/s]')
    }
  })
}

test('what opens over the legend stays clickable', async ({ page }) => {
  await mount(page, 'Gradient')
  const plate = page.locator('.colourbar-container')
  await expect(plate).toBeVisible()
  // Like a panel of the map controls, which have z-index 3
  await plate.evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect()
    const panel = document.createElement('button')
    panel.textContent = 'Max'
    panel.style.cssText = `position:fixed;z-index:3;left:${left}px;top:${top}px;width:${width}px;height:${height}px`
    element.closest('[data-testid="map"]')!.append(panel)
  })
  await page.getByRole('button', { name: 'Max' }).click({ timeout: 2000 })
})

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

/** The plate, the slider and the map, and whether the slider was moved */
async function measureSlider(page: Page) {
  return page.getByTestId('map').evaluate((map) => {
    const rect = (element: Element) => element.getBoundingClientRect().toJSON()
    const slider = map.querySelector<HTMLElement>('.elevation-slider')!
    return {
      map: rect(map),
      plate: rect(map.querySelector('.colourbar-container')!),
      slider: rect(slider),
      bottom: slider.style.bottom,
    }
  })
}

for (const density of ['compact', 'touch']) {
  for (const classes of [8, 10, 12]) {
    test(`${classes} classes keep the slider on the map, ${density}`, async ({
      page,
    }) => {
      await mount(page, 'ClassesWithElevation', {
        width: 320,
        density,
        classes,
      })
      await expect(async () => {
        const { map, plate, slider } = await measureSlider(page)
        expect(slider.top).toBeGreaterThanOrEqual(map.top)
        // Below the controls at the top of the map
        expect(plate.top).toBeGreaterThanOrEqual(map.top + 56)
        expect(plate.right <= slider.left || plate.top >= slider.bottom).toBe(
          true,
        )
      }).toPass({ timeout: 5000 })
    })
  }
}

test('a legend too tall for the map scrolls with the keyboard', async ({
  page,
}) => {
  await mount(page, 'ClassesWithElevation', { width: 240, classes: 12 })
  const legend = page.getByRole('figure', { name: 'Map legend' })
  await expect(legend).toHaveAttribute('tabindex', '0')
  await legend.focus()
  await page.keyboard.press('End')
  await expect
    .poll(() => legend.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0)
  await expect(page.getByText('Class 12:')).toBeInViewport()
})

test('the slider stays when the legend does not reach it', async ({ page }) => {
  await mount(page, 'ShortClassesWithElevation', { width: 320 })
  await expect(page.locator('.elevation-slider')).toBeVisible()
  await expect
    .poll(async () => {
      const { plate, slider } = await measureSlider(page)
      return plate.right <= slider.left
    })
    .toBe(true)
  expect((await measureSlider(page)).bottom).toBe('127px')
  await expect(
    page.getByRole('figure', { name: 'Map legend' }),
  ).not.toHaveAttribute('tabindex')
})

for (const width of [300, 320, 640]) {
  test(`close values are not rounded on a ${width}px map`, async ({ page }) => {
    await mount(page, 'Values', {
      width,
      title: 'Level [m]',
      values: [1000.001, 1000.002, 1000.003, 1000.004],
    })
    const labels = page.getByRole('img').locator('text')
    await expect(labels.first()).toHaveText('1000.001')
    await expect(labels.last()).toHaveText('1000.004')
    const texts = await labels.allTextContents()
    expect(new Set(texts.map((t) => t.trim())).size).toBe(texts.length)
  })
}

/** Takes a map screenshot and returns which colours are in it */
async function captureColours(page: Page, colours: number[]) {
  return page.getByTestId('map').evaluate(async (map, reds) => {
    const { captureNodeScreenshot } = await (window as any).importScreenshot()
    const canvas = document.createElement('canvas')
    canvas.width = map.clientWidth
    canvas.height = map.clientHeight
    canvas.style.cssText =
      'position:absolute;top:0;left:0;visibility:hidden;pointer-events:none'
    map.append(canvas)
    const blob = await captureNodeScreenshot(
      {
        getCanvas: () => canvas,
        loaded: () => true,
        on: (_: string, render: () => void) => setTimeout(render),
        off: () => {},
        triggerRepaint: () => {},
      },
      { legend: map.querySelector('.colourbar-container') },
    )
    canvas.remove()
    const image = await createImageBitmap(blob)
    const output = new OffscreenCanvas(image.width, image.height)
    const context = output.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, image.width, image.height)
    const found = new Set<number>()
    for (let i = 0; i < data.length; i += 4) {
      // The boxes, drawn with little or no blending
      if (
        Math.abs(data[i + 1] - 90) < 3 &&
        Math.abs(data[i + 2] - 200) < 3 &&
        data[i + 3] === 255
      ) {
        found.add(Math.round(data[i] / 10) * 10)
      }
    }
    return reds.filter((red) => !found.has(red))
  }, colours)
}

for (const classes of [14, 24]) {
  test(`a map screenshot has all ${classes} classes of a scrolled legend`, async ({
    page,
  }) => {
    await mount(page, 'DistinctClasses', { width: 760, classes })
    const legend = page.getByRole('figure', { name: 'Map legend' })
    await expect(legend).toHaveAttribute('tabindex', '0')
    await legend.evaluate((element) => (element.scrollTop = 80))
    const state = () =>
      legend.evaluate((element) => ({
        html: element.parentElement!.innerHTML,
        scroll: element.scrollTop,
        box: element.getBoundingClientRect().toJSON(),
      }))
    const before = await state()

    const reds = Array.from({ length: classes }, (_, i) => i * 10)
    expect(await captureColours(page, reds)).toEqual([])
    expect(await state()).toEqual(before)
  })
}

test('opening the elevation value does not move the slider', async ({
  page,
}) => {
  await mount(page, 'ClassesWithElevation', {
    width: 320,
    height: 600,
    classes: 12,
  })
  const value = page.locator('.elevation-slider__edit-button')
  await expect(value).toBeVisible()
  const slider = page.locator('.elevation-slider')
  // Placed once the legend is measured
  await expect
    .poll(async () => (await measureSlider(page)).plate.height)
    .toBeGreaterThan(300)
  const before = await slider.boundingBox()
  await value.click()
  await expect(page.getByRole('textbox', { name: 'Elevation' })).toBeFocused()
  await page.waitForTimeout(300)
  expect(await slider.boundingBox()).toEqual(before)
})

for (const width of [390, 640]) {
  test(`says what, over which period and in which unit, ${width}px`, async ({
    page,
  }) => {
    await mount(page, 'Heading', { width })
    const legend = page.getByRole('figure', { name: 'Map legend' })
    const heading = legend.getByTitle('Precipitation · sum over 1 d · mm')
    await expect(heading).toHaveText(/^Precipitation · sum over 1 d · mm$/)
    // One row, not cut off
    const fits = await heading.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    )
    expect(fits).toBe(true)
    expect((await heading.boundingBox())!.height).toBeLessThan(30)
    await expect(legend.getByText('Classic (max 30 mm/hr)')).toBeVisible()
    await expect(legend.getByRole('listitem')).toHaveText(['No data'])
    await expect(legend.getByText('Values above 30 at this time')).toBeVisible()
  })
}

test('ends the line of the title with the age, or gives it its own', async ({
  page,
}) => {
  await mount(page, 'Age', { width: 360 })
  await expect(page.getByRole('figure')).toContainText(
    /Classic \(max 30 mm\/hr\)\s+· 16 h old/,
  )
  // Too long for one line: the age is not lost
  await mount(page, 'Age', { width: 200 })
  const title = page.getByText('Classic (max 30 mm/hr)')
  const age = page.getByText('16 h old')
  await expect(age).toBeVisible()
  expect((await age.boundingBox())!.y).toBeGreaterThan(
    (await title.boundingBox())!.y + 8,
  )
})

test('keeps the swatches of a list of classes apart from the outside ones', async ({
  page,
}) => {
  await mount(page, 'HeadingClasses', { width: 640, theme: 'dark' })
  await expect(page.getByRole('listitem')).toHaveText(['Above 2'])
  // A long name is shortened, never the period or the unit
  const period = page.getByText('sum over 15 min · mm')
  const plate = (await page.getByRole('figure').boundingBox())!
  const box = (await period.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(plate.x + plate.width)
  const border = await page
    .locator('.box')
    .first()
    .evaluate((element) => getComputedStyle(element).borderColor)
  expect(border).not.toBe('rgb(0, 0, 0)')
})

for (const [width, lang] of [
  [320, 'en'],
  [320, 'de'],
  [340, 'de'],
  [360, 'en'],
] as const) {
  test(`never cuts the unit, ${lang} at ${width}px`, async ({ page }) => {
    await mount(page, lang === 'en' ? 'LongHeading' : 'LongHeadingGerman', {
      width,
    })
    const plate = (await page.getByRole('figure').boundingBox())!
    const unit = (await page
      .getByText('mm/15 min', { exact: true })
      .boundingBox())!
    expect(unit.x).toBeGreaterThanOrEqual(plate.x)
    expect(unit.x + unit.width).toBeLessThanOrEqual(plate.x + plate.width)
  })
}

test('gives the name the first line when the period goes to the second', async ({
  page,
}) => {
  await mount(page, 'LongHeading', { width: 320 })
  const plate = (await page.getByRole('figure').boundingBox())!
  const name = (await page
    .getByText('Precipitation of the composite')
    .boundingBox())!
  const unit = (await page
    .getByText('mm/15 min', { exact: true })
    .boundingBox())!
  expect(unit.y).toBeGreaterThan(name.y + name.height / 2)
  expect(name.width).toBeGreaterThan(plate.width * 0.6)
})
