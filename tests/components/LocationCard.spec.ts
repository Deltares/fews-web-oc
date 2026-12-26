import { test, expect, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { expectNoViolations } from './axe'

const story = 'spatialdisplay/SpatialDisplay/LocationCards'
const noChart = 'spatialdisplay/SpatialDisplay/LocationCardsNoChart'

type StoryWindow = Window & { storyMap: MapLibreMap }

const card = (page: Page) => page.getByTestId('location-card')
/** It is there while the chart of a location is open */
const selected = (page: Page) => page.locator('.maplibregl-marker')

const weir: [number, number] = [4.5, 52]
const lock: [number, number] = [5, 52]
const pump: [number, number] = [5, 52.2]
const mill: [number, number] = [5.5, 52]
const basin: [number, number] = [4.6, 51.6]

/** Shows the part with all locations, and waits until they are drawn */
async function open(page: Page, zoom = 7.6) {
  await page.waitForFunction(() => 'storyMap' in window)
  await page.evaluate((zoom) => {
    const { storyMap } = window as unknown as StoryWindow
    storyMap.jumpTo({ center: [4.8, 51.9], zoom })
  }, zoom)
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { storyMap } = window as unknown as StoryWindow
        const ids = storyMap
          .queryRenderedFeatures()
          .map(({ properties }) => properties.locationId)
        return ['weir', 'mill', 'basin'].every((id) => ids.includes(id))
      }),
    )
    .toBe(true)
}

/** Where a location is on the page */
const placeOf = (page: Page, lngLat: [number, number]) =>
  page.evaluate((lngLat) => {
    const { storyMap } = window as unknown as StoryWindow
    const { left, top } = storyMap.getContainer().getBoundingClientRect()
    const { x, y } = storyMap.project(lngLat)
    return { x: left + x, y: top + y }
  }, lngLat)

async function pointAt(page: Page, lngLat: [number, number]) {
  const { x, y } = await placeOf(page, lngLat)
  await page.mouse.move(x - 2, y)
  await page.mouse.move(x, y)
}

const getCenter = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as StoryWindow).storyMap.getCenter().toString(),
  )

/** Counts the clicks that reach the map */
async function countClicks(page: Page) {
  await page.evaluate(() => {
    const { storyMap } = window as unknown as StoryWindow
    Object.assign(window, { clicks: 0 })
    storyMap.on('click', () => (window as unknown as Counter).clicks++)
  })
  return () => page.evaluate(() => (window as unknown as Counter).clicks)
}
type Counter = { clicks: number }

/** From here on the time only goes on when the test says so */
async function stopTime(page: Page) {
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + 1000)
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 })
  await page.clock.install({ time: new Date('2026-01-05T10:10:00Z') })
})

test.describe('with a mouse', () => {
  test('the card has the level and its peak, and asks for nothing', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await open(page)
    // The story answers `fetch` itself, so the browser sees no requests
    await page.evaluate(() => {
      const calls: string[] = []
      const { fetch } = window
      window.fetch = (input, init) => {
        calls.push(input instanceof Request ? input.url : String(input))
        return fetch(input, init)
      }
      Object.assign(window, { calls })
    })
    await pointAt(page, weir)
    await expect(card(page)).toBeVisible()
    await expect(card(page).locator('p')).toHaveText([
      'Weir',
      /^\s*Warning · H · \+1 crossing$/,
      /^Peak 215\.01 · 13 Jan, \d\d:00 · in 8 d$/,
    ])
    const calls = await page.evaluate(
      () => (window as unknown as { calls: string[] }).calls,
    )
    // The icon of the level can be asked for: the map has it already
    expect(calls.filter((url) => !url.endsWith('.svg'))).toEqual([])
    await expectNoViolations(page, '[data-testid=location-card]')

    // Clear of the icon itself
    const { y } = await placeOf(page, weir)
    const box = (await card(page).boundingBox())!
    expect(box.y + box.height).toBeLessThan(y - 8)
  })

  test('a location without a crossing has its name only', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await open(page)
    await pointAt(page, mill)
    await expect(card(page).locator('p')).toHaveText(['Mill'])
  })

  test('an area has a card where the pointer is, and a point in it goes first', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await open(page)
    await pointAt(page, basin)
    await expect(card(page)).toContainText('Basin')
    await expect(card(page)).toContainText('Flood')
    const { x } = await placeOf(page, basin)
    const box = (await card(page).boundingBox())!
    expect(Math.abs(box.x + box.width / 2 - x)).toBeLessThan(3)
  })

  test('the pointer can go to the card, and it closes when both are left', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await open(page)
    await pointAt(page, weir)
    await expect(card(page)).toBeVisible()
    const box = (await card(page).boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
      steps: 4,
    })
    await page.waitForTimeout(500)
    await expect(card(page)).toBeVisible()

    await page.mouse.move(box.x + box.width / 2, box.y - 60)
    await expect(card(page)).toHaveCount(0)
  })

  test('Escape closes it until the pointer comes back', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await open(page)
    await pointAt(page, weir)
    await expect(card(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(card(page)).toHaveCount(0)
    const { x, y } = await placeOf(page, weir)
    await page.mouse.move(x + 1, y + 1)
    await page.waitForTimeout(400)
    await expect(card(page)).toHaveCount(0)

    await page.mouse.move(x, y + 60)
    await page.waitForTimeout(100)
    await pointAt(page, weir)
    await expect(card(page)).toBeVisible()
  })

  test('a click opens the chart at once, without a card', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await open(page)
    const { x, y } = await placeOf(page, weir)
    await page.mouse.click(x, y)
    await expect(selected(page)).toHaveCount(1)
    await expect(card(page)).toHaveCount(0)
  })

  test('a click on the card opens its own location, not one below it', async ({
    mount,
    page,
  }) => {
    // The map stays next to the chart
    await page.setViewportSize({ width: 1600, height: 800 })
    await mount(story)
    await open(page, 6.4)
    await pointAt(page, lock)
    await expect(card(page)).toContainText('Lock')
    // The card covers the pump
    const hidden = await placeOf(page, pump)
    const box = (await card(page).boundingBox())!
    expect(hidden.y).toBeGreaterThan(box.y)
    expect(hidden.y).toBeLessThan(box.y + box.height)
    await page.mouse.move(hidden.x, hidden.y, { steps: 5 })
    await page.waitForTimeout(200)
    await page.mouse.down()
    await page.waitForTimeout(80)
    await page.mouse.up()
    // The second click of a double click is not for what was below the card
    await page.mouse.down({ clickCount: 2 })
    await page.mouse.up({ clickCount: 2 })
    await expect(selected(page)).toHaveCount(1)
    await expect(card(page)).toHaveCount(0)
    await expect
      .poll(async () => {
        const { x, y } = await placeOf(page, lock)
        const marker = await selected(page).boundingBox()
        if (!marker) return Infinity
        return Math.hypot(
          marker.x + marker.width / 2 - x,
          marker.y + marker.height - y,
        )
      })
      .toBeLessThan(8)
  })

  for (const [name, distance] of [
    ['just next to it', 7],
    ['far from it', 40],
  ] as const) {
    test(`a press on the card that ends ${name} is no click on the map`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: 1600, height: 800 })
      await mount(story)
      await open(page)
      const getClicks = await countClicks(page)
      await pointAt(page, weir)
      await expect(card(page)).toBeVisible()
      const box = (await card(page).boundingBox())!
      const x = box.x + box.width / 2
      await page.mouse.move(x, box.y + 3, { steps: 4 })
      await page.mouse.down()
      await page.mouse.move(x, box.y - distance, { steps: 2 })
      await page.mouse.up()
      expect(await getClicks()).toBe(0)
      await expect(selected(page)).toHaveCount(0)

      // The next one is
      await page.mouse.down()
      await page.mouse.up()
      expect(await getClicks()).toBe(1)
    })
  }

  test('after a click on the card only a second one at that place is skipped', async ({
    mount,
    page,
  }) => {
    // The map stays next to the chart
    await page.setViewportSize({ width: 1600, height: 800 })
    await mount(story)
    await open(page)
    const getClicks = await countClicks(page)
    await pointAt(page, weir)
    await expect(card(page)).toBeVisible()
    const box = (await card(page).boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + 5]
    await page.mouse.move(x, y, { steps: 4 })
    await stopTime(page)
    await page.mouse.click(x, y)
    await expect(card(page)).toHaveCount(0)
    await page.mouse.click(x + 2, y)
    expect(await getClicks()).toBe(0)
    await page.mouse.click(x - 100, y + 130)
    expect(await getClicks()).toBe(1)
    await page.clock.runFor(600)
    await page.mouse.click(x, y)
    expect(await getClicks()).toBe(2)
  })

  test('with the key for several, a click on the card adds its location', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 800 })
    await mount(story)
    await open(page)
    const { x, y } = await placeOf(page, mill)
    await page.mouse.click(x, y)
    await expect(selected(page)).toHaveCount(1)
    await page.waitForTimeout(500)
    await pointAt(page, weir)
    await expect(card(page)).toContainText('Weir')
    await page.keyboard.down('Control')
    await card(page).dispatchEvent('click', { ctrlKey: true })
    await page.keyboard.up('Control')
    await expect(selected(page)).toHaveCount(2)
  })

  test('where a location has no chart, a click on the card does nothing', async ({
    mount,
    page,
  }) => {
    await mount(noChart)
    await open(page)
    await pointAt(page, weir)
    await expect(card(page)).toBeVisible()
    await card(page).click()
    await page.waitForTimeout(600)
    await expect(card(page)).toBeVisible()
    await expect(selected(page)).toHaveCount(0)
  })

  test('an area on the way to the card does not take its place', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await open(page)
    await pointAt(page, weir)
    await expect(card(page)).toContainText('Weir')
    // To the area, for longer than a card takes to open
    const { x, y } = await placeOf(page, basin)
    await stopTime(page)
    await page.mouse.move(x, y)
    await page.clock.runFor(200)
    await expect(card(page)).toContainText('Weir')
    await page.clock.runFor(200)
    await expect(card(page)).toContainText('Basin')
  })

  test('it goes when the map moves or a filter takes the location away', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await open(page)
    await pointAt(page, weir)
    await expect(card(page)).toBeVisible()
    await page.mouse.wheel(0, -200)
    await expect(card(page)).toHaveCount(0)

    await open(page)
    await pointAt(page, weir)
    await expect(card(page)).toBeVisible()
    await page
      .getByRole('group', { name: 'Kinds of locations' })
      .getByLabel('Weirs', { exact: true })
      .evaluate((button: HTMLElement) => button.click())
    await expect(card(page)).toHaveCount(0)
    // It is gone, so it does not take the Escape of something else
    await page.evaluate(() => {
      window.addEventListener('keydown', ({ key }) =>
        Object.assign(window, { lastKey: key }),
      )
    })
    await page.keyboard.press('Escape')
    expect(
      await page.evaluate(
        () => (window as unknown as { lastKey?: string }).lastKey,
      ),
    ).toBe('Escape')
  })

  test('a dimmed location has a card as well', async ({ mount, page }) => {
    await mount(story)
    await open(page)
    await page
      .getByRole('complementary')
      .getByRole('button', { name: /^Level: Watch/ })
      .click()
    await pointAt(page, mill)
    await expect(card(page)).toContainText('Mill')
  })
})

test.describe('with the keyboard', () => {
  /** The list in the menu of the locations control */
  const list = (page: Page) =>
    page.getByRole('list', { name: 'In this part of the map' })

  test('the list shows the card of each row and says it', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 800 })
    await mount(story)
    await open(page)
    await page
      .getByRole('button', { name: 'Kinds and selected locations' })
      .press('Enter')
    const rows = list(page).getByRole('button')
    // The highest level first; the canal and the harbour are elsewhere
    await expect(rows).toHaveText([
      /^Basin/,
      /^Pump/,
      /^Weir/,
      /^Bridge/,
      /^Lock/,
      /^Mill/,
    ])
    await rows.first().focus()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await expect(rows.nth(2)).toBeFocused()
    await expect(card(page)).toContainText('Weir')
    await expect(page.getByTestId('location-spoken')).toHaveText(
      /^Weir, Warning, H · \+1 crossing, Peak 215\.01/,
    )
    // The menu does not cover it
    await expect
      .poll(() =>
        card(page).evaluate((element) => {
          const { right, top } = element.getBoundingClientRect()
          const corner = document.elementFromPoint(right - 4, top + 4)
          return element.contains(corner)
        }),
      )
      .toBe(true)
    await page.keyboard.press('Escape')
    await expect(card(page)).toHaveCount(0)
    await expect(rows.nth(2)).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(list(page)).toHaveCount(0)
    await expect(selected(page)).toHaveCount(1)
    await expect(card(page)).toHaveCount(0)
  })
})

test('where a location has no chart, Enter shows the card again after Escape', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 800 })
  await mount(noChart)
  await open(page)
  await page
    .getByRole('button', { name: 'Kinds and selected locations' })
    .press('Enter')
  const row = page
    .getByRole('list', { name: 'In this part of the map' })
    .getByRole('button', { name: /^Weir/ })
  await row.focus()
  for (let time = 0; time < 2; time++) {
    await page.keyboard.press('Enter')
    await expect(card(page)).toContainText('Weir')
    await page.keyboard.press('Escape')
    await expect(card(page)).toHaveCount(0)
    await expect(row).toBeVisible()
  }
})

test('a tool to measure closes the card, and has none in its way', async ({
  mount,
  page,
}) => {
  await mount('spatialdisplay/MapState/Default', {
    canMeasure: true,
    locations: [[5, 52]],
  })
  const list = page.getByRole('list', { name: 'In this part of the map' })
  const tool = page.locator(
    '.maplibregl-terradraw-measure-add-linestring-button',
  )
  await expect(tool).toBeVisible()
  await page
    .getByRole('button', { name: 'Kinds and selected locations' })
    .press('Enter')
  await list.getByRole('button').focus()
  await page.keyboard.press('ArrowDown')
  await expect(card(page)).toContainText('Gauge 0')
  await tool.evaluate((button: HTMLElement) => button.click())
  await expect(card(page)).toHaveCount(0)
  const { x, y } = await page.evaluate(() => {
    const { storyService } = window as unknown as {
      storyService: { maps: MapLibreMap[] }
    }
    const [map] = storyService.maps
    const { left, top } = map.getContainer().getBoundingClientRect()
    const place = map.project([5, 52])
    return { x: left + place.x, y: top + place.y }
  })
  await page.mouse.move(x - 2, y)
  await page.mouse.move(x, y)
  await page.waitForTimeout(500)
  await expect(card(page)).toHaveCount(0)
})

test.describe('with a finger', () => {
  test.use({ hasTouch: true, isMobile: true })

  test.beforeEach(({ page }) =>
    page.setViewportSize({ width: 390, height: 844 }),
  )

  /** Holds a finger on a place, after moving it by `dx` */
  async function hold(page: Page, lngLat: [number, number], dx = 0) {
    const { x, y } = await placeOf(page, lngLat)
    const session = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', by = 0) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: x + by, y }],
      })
    await send('touchStart')
    if (dx) for (let i = 1; i <= 5; i++) await send('touchMove', (dx * i) / 5)
    await page.waitForTimeout(700)
    await send('touchEnd')
    await session.detach()
  }
  const phone = 'spatialdisplay/SpatialDisplay/LocationCardsPhone'

  test('a long press shows the card, without a chart or a menu', async ({
    mount,
    page,
  }) => {
    await mount(phone)
    await open(page, 6.6)
    await hold(page, weir)
    await expect(card(page)).toContainText('Peak 215.01')
    await page.waitForTimeout(500)
    await expect(selected(page)).toHaveCount(0)
    await expect(card(page)).toBeVisible()
    const box = (await card(page).boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)

    // A tap on it is one on its location
    await page.touchscreen.tap(box.x + 20, box.y + 10)
    await expect(selected(page)).toHaveCount(1)
    await expect(card(page)).toHaveCount(0)
  })

  test('where a location has no chart, a row closes the sheet and shows the card', async ({
    mount,
    page,
  }) => {
    await mount(`${noChart}Phone`)
    await open(page, 6.6)
    await page
      .getByRole('button', { name: 'Kinds and selected locations' })
      .tap()
    const list = page.getByRole('list', { name: 'In this part of the map' })
    await list.getByRole('button', { name: /^Weir/ }).tap()
    await expect(list).toHaveCount(0)
    await expect(card(page)).toContainText('Weir')
    await page.waitForTimeout(600)
    // Nothing covers it, and a tap on it does nothing
    await card(page).tap()
    await expect(card(page)).toBeVisible()
    await expect(selected(page)).toHaveCount(0)
    await page.touchscreen.tap(350, 420)
    await expect(card(page)).toHaveCount(0)
  })

  test('the menu of the browser stays away', async ({ mount, page }) => {
    await mount(phone)
    await open(page, 6.6)
    const { x, y } = await placeOf(page, weir)
    const isPrevented = await page.evaluate(
      ({ x, y }) => {
        const { storyMap } = window as unknown as StoryWindow
        const canvas = storyMap.getCanvas()
        const touch = new Touch({
          identifier: 1,
          target: canvas,
          clientX: x,
          clientY: y,
        })
        canvas.dispatchEvent(
          new TouchEvent('touchstart', { touches: [touch], bubbles: true }),
        )
        const menu = new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
        })
        canvas.dispatchEvent(menu)
        return menu.defaultPrevented
      },
      { x, y },
    )
    expect(isPrevented).toBe(true)
  })

  test('a tap opens the chart, and moving the map shows no card', async ({
    mount,
    page,
  }) => {
    await mount(phone)
    await open(page, 6.6)
    const before = await getCenter(page)
    await hold(page, weir, 60)
    expect(await getCenter(page)).not.toBe(before)
    await expect(card(page)).toHaveCount(0)

    const { x, y } = await placeOf(page, weir)
    await page.touchscreen.tap(x, y)
    await expect(selected(page)).toHaveCount(1)
    await page.waitForTimeout(400)
    await expect(card(page)).toHaveCount(0)
  })
})
