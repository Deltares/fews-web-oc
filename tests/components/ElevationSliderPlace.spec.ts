import { test, expect, type Page } from '@playwright/test'

const story = 'spatialdisplay/MapState/Default'

/** What the slider covers, and where it is */
function measure(page: Page) {
  return page.locator('.elevation-slider').evaluate((slider: HTMLElement) => {
    // What holds the map with all on it, and the header of the pane
    const map = slider.offsetParent!
    const parts = [
      slider,
      slider.querySelector('.elevation-slider__tooltip')!,
    ].map((part) => part.getBoundingClientRect())
    const others = map.querySelectorAll(
      [
        'button',
        '.spatial-display__slider',
        '.map-legend__plate',
        '.map-status-line__plate',
        '.maplibregl-ctrl-scale',
      ].join(),
    )
    const covered = [...others]
      .filter(
        (other) =>
          !slider.contains(other) &&
          other.checkVisibility({ visibilityProperty: true }),
      )
      .filter((other) => {
        const box = other.getBoundingClientRect()
        return parts.some(
          (part) =>
            box.width > 0 &&
            part.left < box.right &&
            part.right > box.left &&
            part.top < box.bottom &&
            part.bottom > box.top,
        )
      })
      .map(
        (other) =>
          other.getAttribute('aria-label') ??
          (other.getAttribute('class') || other.textContent),
      )
    const area = map.getBoundingClientRect()
    const track = slider.querySelector('[data-slot=slider-control]')!
    return {
      covered,
      isOnMap: parts.every(
        (part) =>
          part.left >= area.left &&
          part.right <= area.right &&
          part.top >= area.top &&
          part.bottom <= area.bottom,
      ),
      track: track.getBoundingClientRect().height,
      right: area.right - parts[0].right,
    }
  })
}

async function expectFree(page: Page) {
  await expect(page.locator('.elevation-slider')).toBeVisible()
  await expect(page.locator('.map-legend__plate')).toBeVisible()
  await expect(async () => {
    const { covered, isOnMap, track } = await measure(page)
    expect(covered).toEqual([])
    expect(isOnMap).toBe(true)
    expect(track).toBeGreaterThanOrEqual(44)
  }).toPass({ timeout: 5000 })
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 850 })
  await page.clock.install({ time: new Date('2026-12-26T10:10:00Z') })
})

const map = { layer: 'wind', hasLevels: true, hasLayerControls: true }
const tools = { canMeasure: true }

for (const [name, props] of Object.entries({
  'a small panel': { framed: true, width: 411, height: 396 },
  'a small panel with tools': {
    framed: true,
    width: 411,
    height: 396,
    ...tools,
  },
  'a panel of 320 by 300': { framed: true, width: 320, height: 300 },
  'a panel of 320 by 300 with tools': {
    framed: true,
    width: 320,
    height: 300,
    ...tools,
  },
  'a small panel of the classic layout': { width: 420, height: 320 },
  'a low wide panel with tools': {
    framed: true,
    width: 900,
    height: 320,
    ...tools,
  },
  'a full map with tools': { framed: true, height: 700, ...tools },
})) {
  test(`the depth slider covers nothing on ${name}`, async ({
    mount,
    page,
  }) => {
    await mount(story, { ...map, ...props })
    await expectFree(page)
  })
}

for (const [name, props] of Object.entries({
  compact: {},
  touch: { density: 'touch' },
  'with tools': tools,
})) {
  test(`the depth slider covers nothing at 390 px, ${name}`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await mount(story, { ...map, height: 600, ...props })
    await expectFree(page)
  })
}

test('the depth slider keeps its place on a large map', async ({
  mount,
  page,
}) => {
  await mount(story, { ...map, framed: true, width: 1100, height: 700 })
  await expectFree(page)
  const { track, right } = await measure(page)
  expect(track).toBe(200)
  expect(right).toBe(5)
})

test('the depth slider covers neither the older run nor the value at a point', async ({
  mount,
  page,
}) => {
  await mount(story, {
    ...map,
    ...tools,
    framed: true,
    runs: 'older',
    width: 480,
    height: 460,
  })
  await expectFree(page)
  await page.getByRole('button', { name: 'Choose a run', exact: true }).click()
  await expect(page.getByTestId('map-run')).toBeVisible()
  await expectFree(page)
  await page
    .getByRole('region', { name: 'Map' })
    .click({ position: { x: 150, y: 150 } })
  await expect(page.locator('.map-legend__readout')).toBeVisible()
  await expectFree(page)
})

test('the depth slider follows the size of its map', async ({
  mount,
  page,
}) => {
  await mount(story, { ...map, framed: true, height: 700 })
  await expectFree(page)
  const host = page.getByTestId('map-host')
  await host.evaluate((element) => (element.style.height = '320px'))
  await expectFree(page)
  await host.evaluate((element) => (element.style.height = '700px'))
  await expect.poll(async () => (await measure(page)).track).toBe(200)
})
