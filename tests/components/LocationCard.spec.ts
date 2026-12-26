import { test, expect, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { expectNoViolations } from './axe'

const story = 'spatialdisplay/SpatialDisplay/LocationCards'

type StoryWindow = Window & { storyMap: MapLibreMap }

const card = (page: Page) => page.getByTestId('location-card')
/** It is there while the chart of a location is open */
const selected = (page: Page) => page.locator('.maplibregl-marker')

const weir: [number, number] = [4.5, 52]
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
    const requests: string[] = []
    page.on('request', (request) => requests.push(request.url()))
    await pointAt(page, weir)
    await expect(card(page)).toBeVisible()
    await expect(card(page).locator('p')).toHaveText([
      'Weir',
      /^\s*Warning · H · \+1 crossing$/,
      /^Peak 215\.01 · 13 Jan, \d\d:00 · in 8 d$/,
    ])
    expect(
      requests.filter((url) => /thresholds|tooltip|param/.test(url)),
    ).toEqual([])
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

    // A tap on it closes it, and does nothing on the map
    await page.touchscreen.tap(box.x + 20, box.y + 10)
    await expect(card(page)).toHaveCount(0)
    await page.waitForTimeout(500)
    await expect(selected(page)).toHaveCount(0)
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
