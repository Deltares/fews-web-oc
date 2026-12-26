import { test, expect, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { expectNoViolations } from './axe'

const story = 'spatialdisplay/MapState/Default'

interface StoryService {
  requests: { request: string }[]
  maps: MapLibreMap[]
  valueQueries: Record<string, string>[]
  /** What newer data adds to the values */
  added: number
  unit: string
}
type StoryWindow = Window & { storyService: StoryService }

const readout = (page: Page) =>
  page.getByRole('region', { name: 'Value at a point' })
const value = (page: Page) => page.getByTestId('point-value')
const marker = (page: Page) => page.getByTestId('map-point')
const spoken = (page: Page) => page.locator('[aria-live="polite"].tw\\:sr-only')
const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()
const getQueries = (page: Page) =>
  page.evaluate(
    () => (window as unknown as StoryWindow).storyService.valueQueries,
  )

/** Waits until the first picture is on the map */
async function isDrawn(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const [map] = (window as unknown as StoryWindow).storyService.maps
        const raster = map
          ?.getStyle()
          .layers.find(({ type }) => type === 'raster')
        return raster && map.getPaintProperty(raster.id, 'raster-opacity')
      }),
    )
    .toBe(1)
  await expect(page.getByRole('figure', { name: 'Map legend' })).toBeVisible()
  await page.waitForTimeout(300)
}

/** On the map, away from the controls */
async function clickMap(page: Page, x = 500, y = 200, clickCount = 1) {
  await page
    .getByRole('region', { name: 'Map', exact: true })
    .click({ position: { x, y }, clickCount })
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 })
  await page.clock.install({ time: new Date('2026-12-26T10:10:00Z') })
})

test('a click reads the value of the picture, with a mark on the scale', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  await clickMap(page)
  await expect(value(page)).toHaveText('5 mm')
  await expect(readout(page)).toContainText(/at 26 Dec, \d\d:00/)
  await expect(readout(page)).toContainText(/\d\d\.\d{3}° N, \d\.\d{3}° E/)
  await expect(marker(page)).toBeVisible()
  await expect(page.getByTestId('scale-mark')).toBeVisible()
  await expect(spoken(page)).toHaveText(/^5 mm, at 26 Dec, .* N, .* E$/)

  const queries = await getQueries(page)
  expect(queries).toHaveLength(1)
  expect(queries[0]).toMatchObject({
    layers: 'rain',
    startTime: '2026-12-26T10:00:00.000Z',
    endTime: '2026-12-26T10:00:00.000Z',
  })
  expect(queries[0].bbox.split(',')).toHaveLength(4)
  await expectNoViolations(page, '.map-legend')

  await press(page, 'Close value')
  await expect(readout(page)).toHaveCount(0)
  await expect(marker(page)).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Map' })).toBeFocused()
})

test('a double click opens the chart and reads nothing', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  await clickMap(page, 500, 200, 2)
  await expect(page.getByTestId('chart')).toHaveText(/^\d+\.\d+,\d+\.\d+$/)
  await page.waitForTimeout(600)
  await expect(readout(page)).toHaveCount(0)
  expect(await getQueries(page)).toEqual([])
})

test('opens the chart of the point', async ({ mount, page }) => {
  await mount(story)
  await isDrawn(page)
  await clickMap(page)
  await press(page, 'Open chart')
  await expect(page.getByTestId('chart')).toHaveText(/^\d+\.\d+,\d+\.\d+$/)
})

test('adds up the steps of the period on the map', async ({ mount, page }) => {
  await mount(story, { layer: 'total' })
  await isDrawn(page)
  await clickMap(page)
  // 5 to 10 h: 2.5 + 3 + 3.5 + 4 + 4.5 + 5
  await expect(value(page)).toHaveText('22.5 mm')
  await expect(readout(page)).toContainText(/6 h sum to 26 Dec, .* · 6 steps/)

  // 8 to 13 h, and 12 h has no value
  for (let step = 0; step < 3; step++) await press(page, 'Next time step')
  await expect(readout(page)).toContainText('5 of 6 steps')
  await expect(value(page)).toHaveText('25.5 mm')
})

test('says that there is no value, never 0', async ({ mount, page }) => {
  await mount(story)
  await isDrawn(page)
  await clickMap(page)
  await press(page, 'Next time step')
  await press(page, 'Next time step')
  await expect(value(page)).toHaveText('No value here')
  await expect(page.getByTestId('scale-mark')).toHaveCount(0)
})

test('reads again only when the time rests, and never shows a late answer', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  await press(page, 'Values wait')
  await clickMap(page)
  await expect(value(page)).toHaveText('Reading …')
  await press(page, 'Values come')
  await press(page, 'Next time step')
  await expect(value(page)).toHaveText('5.5 mm')
  await press(page, 'Answer now')
  await page.waitForTimeout(300)
  await expect(value(page)).toHaveText('5.5 mm')

  const before = (await getQueries(page)).length
  await press(page, 'Play')
  await expect(value(page)).toHaveText('…')
  await expect(readout(page)).toContainText('when the time stands still')
  await page.waitForTimeout(1500)
  expect(await getQueries(page)).toHaveLength(before)
  await press(page, 'Pause')
  await expect(value(page)).toHaveText(/mm|No value/)
  expect(await getQueries(page)).toHaveLength(before + 1)
})

test('waits for the picture of the chosen time', async ({ mount, page }) => {
  await mount(story)
  await isDrawn(page)
  await clickMap(page)
  await expect(value(page)).toHaveText('5 mm')
  await press(page, 'Pictures wait')
  await press(page, 'Next time step')
  await expect(value(page)).toHaveText('…')
  await expect(page.getByTestId('map-status')).toContainText('Loading')
  expect(await getQueries(page)).toHaveLength(1)
  await press(page, 'Answer now')
  await expect(value(page)).toHaveText('5.5 mm')
})

test('moving the map asks nothing', async ({ mount, page }) => {
  await mount(story)
  await isDrawn(page)
  await clickMap(page)
  await expect(value(page)).toHaveText('5 mm')
  await page.evaluate(() => {
    const [map] = (window as unknown as StoryWindow).storyService.maps
    map.panBy([60, 20], { duration: 0 })
  })
  await page.waitForTimeout(800)
  await expect(value(page)).toHaveText('5 mm')
  expect(await getQueries(page)).toHaveLength(1)
})

test('tries again after a failure', async ({ mount, page }) => {
  await mount(story)
  await isDrawn(page)
  await press(page, 'Values fail')
  await clickMap(page)
  await expect(value(page)).toHaveText('Value not loaded')
  await press(page, 'Values come')
  await readout(page).getByRole('button', { name: 'Retry' }).focus()
  await page.keyboard.press('Enter')
  await expect(value(page)).toHaveText('5 mm')
  await expect(page.getByRole('region', { name: 'Map' })).toBeFocused()
})

test('sends and names the member of the map', async ({ mount, page }) => {
  await mount(story, { layer: 'members' })
  await isDrawn(page)
  await clickMap(page)
  await expect(readout(page)).toContainText('member 1')
  expect(await getQueries(page)).toEqual([
    expect.objectContaining({ ensembleId: 'spread', ensembleMemberId: '1' }),
  ])
})

test('marks the class of the value in a list', async ({ mount, page }) => {
  await mount(story, { layer: 'classes' })
  await isDrawn(page)
  await clickMap(page)
  await expect(page.locator('.legend-item--marked')).toHaveText('5')
  await expect(page.getByTestId('scale-mark')).toHaveCount(1)
})

test('stays at a next layer that can be read there, and goes at another', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  await clickMap(page)
  await expect(value(page)).toHaveText('5 mm')
  await press(page, 'Layer Snow')
  await expect.poll(async () => (await getQueries(page)).length).toBe(2)
  await expect(value(page)).toHaveText('5 mm')

  await press(page, 'Layer Stations')
  await expect(readout(page)).toHaveCount(0)
  await isDrawn(page)
  await clickMap(page)
  await press(page, 'Layer Rain')
  await page.waitForTimeout(800)
  await expect(readout(page)).toHaveCount(0)
  expect(await getQueries(page)).toHaveLength(2)
})

test('stays at a node whose layer has the place, and goes at one elsewhere', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  await clickMap(page)
  await expect(value(page)).toHaveText('5 mm')
  // The same place is in the layer of that node
  await press(page, 'Far node')
  await page.waitForTimeout(500)
  await expect(value(page)).toHaveText('5 mm')
  expect(await getQueries(page)).toHaveLength(1)

  await press(page, 'Far node and layer')
  await expect(readout(page)).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(await getQueries(page)).toHaveLength(1)
})

test('the legend keeps its height at each step', async ({ mount, page }) => {
  await mount(story)
  await isDrawn(page)
  const heights: number[] = []
  const measure = async () =>
    heights.push(
      (await page.locator('.map-legend__plate').boundingBox())!.height,
    )
  await clickMap(page)
  await expect(value(page)).toHaveText('5 mm')
  await measure()
  await press(page, 'Values wait')
  await press(page, 'Next time step')
  await expect(value(page)).toHaveText('Reading …')
  await measure()
  await press(page, 'Values come')
  await press(page, 'Next time step')
  await expect(value(page)).toHaveText('No value here')
  await measure()
  expect(new Set(heights).size).toBe(1)
})

test('the legend keeps its height while it reads, on a narrow phone in German', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await mount(story, { layer: 'total', locale: 'de-DE' })
  await page.waitForTimeout(1500)
  const map = page.getByRole('region', { name: /^(Map|Karte)$/ })
  const getHeight = async () =>
    (await page.locator('.map-legend__plate').boundingBox())!.height
  await map.click({ position: { x: 150, y: 150 } })
  await expect(value(page)).toHaveText('22.5 mm')
  const setService = (unit: string) =>
    page.evaluate((unit) => {
      ;(window as unknown as StoryWindow).storyService.unit = unit
    }, unit)
  // The next answer is higher than the texts in between
  for (const unit of ['mm', 'mm water equivalent']) {
    await setService(unit)
    const height = await getHeight()
    await press(page, 'Pictures wait')
    await press(page, 'Values wait')
    await page.getByRole('button', { name: 'Nächster Zeitschritt' }).click()
    await expect(value(page)).toHaveText('…')
    expect(await getHeight()).toBe(height)
    await press(page, 'Pictures come')
    await press(page, 'Answer now')
    await expect(value(page)).toHaveText('Wird gelesen …')
    expect(await getHeight()).toBe(height)
    await press(page, 'Values come')
    await press(page, 'Answer now')
    await expect(value(page)).toContainText(unit)
  }
  const height = await getHeight()

  // Another point has a height of its own
  await press(page, 'Values wait')
  await map.click({ position: { x: 230, y: 150 } })
  await expect(value(page)).toHaveText('Wird gelesen …')
  await expect.poll(getHeight).toBeLessThan(height)

  // So has a map of another width
  await press(page, 'Values come')
  await press(page, 'Answer now')
  await expect(value(page)).toContainText('water')
  const atPoint = await getHeight()
  await press(page, 'Values wait')
  await page.getByRole('button', { name: 'Nächster Zeitschritt' }).click()
  await expect(value(page)).toHaveText('Wird gelesen …')
  expect(await getHeight()).toBe(atPoint)
  await page.setViewportSize({ width: 390, height: 640 })
  await expect.poll(getHeight).toBeLessThan(atPoint)
})

test('a long unit goes to the next line, and is not cut', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await mount(story, { layer: 'total', locale: 'de-DE' })
  await page.waitForTimeout(1500)
  await page.evaluate(() => {
    ;(window as unknown as StoryWindow).storyService.unit =
      'mm water equivalent of the snow'
  })
  await page
    .getByRole('region', { name: /^(Map|Karte)$/ })
    .click({ position: { x: 150, y: 150 } })
  await expect(value(page)).toHaveText('22.5 mm water equivalent of the snow')
  const { isCut, wordLines } = await value(page).evaluate((element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    const wordLines: number[] = []
    while (walker.nextNode()) {
      const node = walker.currentNode as Text
      for (const { index, 0: word } of node.data.matchAll(/\S+/g)) {
        const range = document.createRange()
        range.setStart(node, index)
        range.setEnd(node, index + word.length)
        wordLines.push(range.getClientRects().length)
      }
    }
    return { isCut: element.scrollWidth > element.clientWidth, wordLines }
  })
  expect(isCut).toBe(false)
  expect(wordLines).toEqual(Array(7).fill(1))
})

test('one word that is wider than the legend is not cut either', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await mount(story, { layer: 'total', locale: 'de-DE' })
  await page.waitForTimeout(1500)
  const unit = 'Millimeterwasseräquivalentschneehöhe'
  await page.evaluate((unit) => {
    ;(window as unknown as StoryWindow).storyService.unit = unit
  }, unit)
  await page
    .getByRole('region', { name: /^(Map|Karte)$/ })
    .click({ position: { x: 150, y: 150 } })
  await expect(value(page)).toHaveText(`22.5 ${unit}`)
  const { isCut, numberLines } = await value(page).evaluate((element) => ({
    isCut: element.scrollWidth > element.clientWidth,
    numberLines: element.querySelector('span')!.getClientRects().length,
  }))
  expect(isCut).toBe(false)
  expect(numberLines).toBe(1)
})

test('follows newer data without going blank, and tells only another value', async ({
  mount,
  page,
}) => {
  await mount(story)
  await isDrawn(page)
  await clickMap(page)
  await expect(value(page)).toHaveText('5 mm')
  // All that is shown and told from here on
  await page.evaluate(() => {
    const seen: string[] = []
    const told: string[] = []
    Object.assign(window, { seen, told })
    const follow = (selector: string, texts: string[]) => {
      const element = document.querySelector(selector)!
      new MutationObserver(() =>
        texts.push(element.textContent!.replace(/\s+/g, ' ').trim()),
      ).observe(element, {
        childList: true,
        characterData: true,
        subtree: true,
      })
    }
    follow('[data-testid="point-value"]', seen)
    follow('[aria-live="polite"].tw\\:sr-only', told)
  })
  const getTexts = () =>
    page.evaluate(() => {
      const { seen, told } = window as unknown as Record<string, string[]>
      return { seen, told }
    })
  const setService = (added: number) =>
    page.evaluate((added) => {
      ;(window as unknown as StoryWindow).storyService.added = added
    }, added)

  // Newer data with another value
  await setService(1)
  await press(page, 'Values wait')
  await press(page, 'Newer data')
  await expect.poll(async () => (await getQueries(page)).length).toBe(2)
  await expect(value(page)).toHaveText('5 mm')
  expect(await getTexts()).toEqual({ seen: [], told: [] })
  await press(page, 'Answer now')
  await expect(value(page)).toHaveText('6 mm')
  const { seen, told } = await getTexts()
  expect(new Set(seen)).toEqual(new Set(['6 mm']))
  expect(told).toEqual([expect.stringMatching(/^6 mm, /)])
})

test('a long value stays on one line on the narrowest phone, in German', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await mount(story, { layer: 'total', locale: 'de-DE' })
  await page.waitForTimeout(1500)
  await page
    .getByRole('region', { name: /^(Map|Karte)$/ })
    .click({ position: { x: 150, y: 150 } })
  await expect(value(page)).toHaveText('22.5 mm')
  await expect(
    page.getByRole('button', { name: 'Diagramm öffnen' }),
  ).toBeVisible()
  const { lines, isCut, below } = await value(page).evaluate((element) => {
    const plate = element.closest('.map-legend__plate')!
    const button = element
      .closest('section')!
      .querySelector('.point-readout__foot button')!
    const place = element
      .closest('section')!
      .querySelector('.point-readout__place')!
    return {
      lines: Math.round(
        element.clientHeight /
          Number.parseFloat(getComputedStyle(element).lineHeight),
      ),
      isCut: plate.scrollWidth > plate.clientWidth,
      below:
        button.getBoundingClientRect().top >=
          place.getBoundingClientRect().bottom - 1 ||
        button.getBoundingClientRect().left >=
          place.getBoundingClientRect().right,
    }
  })
  expect(lines).toBe(1)
  expect(isCut).toBe(false)
  expect(below).toBe(true)
})

test('leaves a layer alone without charts of a point', async ({
  mount,
  page,
}) => {
  await mount(story, { canDoubleClick: false })
  await isDrawn(page)
  await clickMap(page)
  await page.waitForTimeout(600)
  await expect(readout(page)).toHaveCount(0)
  await expect(page.getByTestId('map-crosshair')).toHaveCount(0)
})

test('is there without a legend too', async ({ mount, page }) => {
  await mount(story, { layer: 'plain' })
  await isDrawn(page)
  await clickMap(page)
  await expect(value(page)).toHaveText('5 mm')
  await expect(page.getByText('Legend not loaded')).toBeVisible()
})

test('a click while measuring is for the measurement', async ({
  mount,
  page,
}) => {
  await mount(story, { canMeasure: true })
  await isDrawn(page)
  await page
    .locator('.maplibregl-terradraw-measure-add-linestring-button')
    .click()
  await clickMap(page)
  await page.waitForTimeout(600)
  await expect(readout(page)).toHaveCount(0)
  expect(await getQueries(page)).toEqual([])
})

test('a click on a location is for the location', async ({ mount, page }) => {
  await mount(story, { locations: [[5, 52]] })
  await isDrawn(page)
  const { x, y } = await page.evaluate(() => {
    const [map] = (window as unknown as StoryWindow).storyService.maps
    return map.project([5, 52])
  })
  await clickMap(page, x, y)
  await expect(page.getByTestId('chart')).toHaveText('gauge-0')
  await page.waitForTimeout(500)
  await expect(readout(page)).toHaveCount(0)
})

test('Enter reads the middle of the map', async ({ mount, page }) => {
  await mount(story)
  await isDrawn(page)
  const crosshair = page.getByTestId('map-crosshair')
  const hint = page.getByText('Enter reads the value here')
  await expect(hint).toBeHidden()
  await page.locator('.maplibregl-ctrl button').first().focus()
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Shift+Tab')
    if (await hint.isVisible()) break
  }
  await expect(hint).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Map', exact: true }),
  ).toHaveAccessibleDescription('Enter reads the value here')
  await page.keyboard.press('Enter')
  await expect(value(page)).toHaveText('5 mm')
  const [mark, middle] = await Promise.all([
    marker(page).boundingBox(),
    crosshair.boundingBox(),
  ])
  expect(Math.abs(mark!.x + mark!.width / 2 - middle!.x)).toBeLessThan(1.5)
  expect(Math.abs(mark!.y + mark!.height / 2 - middle!.y)).toBeLessThan(1.5)
})
