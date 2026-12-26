import { test, expect, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { expectNoViolations } from './axe'

const story = 'spatialdisplay/SpatialDisplay/Filters'

const kinds = (page: Page) =>
  page.getByRole('group', { name: 'Kinds of locations' }).getByRole('button')
const kind = (page: Page, name: string) =>
  kinds(page).and(page.getByLabel(name, { exact: true }))
const label = (page: Page) => page.locator('.map-filter-label__button')
const cause = (page: Page) => page.locator('.map-filter-label__cause')
const overview = (page: Page) => page.getByRole('complementary')
const row = (page: Page, name: string) =>
  overview(page)
    .getByRole('listitem')
    .getByRole('button', { name: new RegExp(name) })
const chip = (page: Page, level: string) =>
  page
    .getByRole('complementary')
    .getByRole('button', { name: new RegExp(`^Level: ${level}`) })
const offMap = (page: Page) =>
  page.getByRole('listitem').filter({ hasText: 'not on map' })

type StoryWindow = Window & { storyMap: MapLibreMap; sent: number }

/** The locations that the map draws now */
const getDrawn = (page: Page) =>
  page.evaluate(() => {
    const map = (window as unknown as StoryWindow).storyMap
    const ids = map
      .queryRenderedFeatures()
      .map(({ properties }) => properties.locationId as string)
    return [...new Set(ids)].filter(Boolean).sort((a, b) => a.localeCompare(b))
  })

const getCamera = (page: Page) =>
  page.evaluate(() => {
    const map = (window as unknown as StoryWindow).storyMap
    const { lng, lat } = map.getCenter()
    return { lng, lat, zoom: map.getZoom(), isMoving: map.isMoving() }
  })

/** Where the locations can be told apart */
async function lookAt(page: Page, center: [number, number], zoom: number) {
  await page.waitForFunction(() => 'storyMap' in window)
  await page.evaluate(
    ([center, zoom]) => {
      ;(window as unknown as StoryWindow).storyMap.jumpTo({ center, zoom })
    },
    [center, zoom] as const,
  )
}

test.beforeEach(async ({ page }) => {
  await page.route('**/test-fews/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path d="M8 1 15 15H1Z"/></svg>',
    }),
  )
})

const near = ['basin', 'bridge', 'canal', 'lock', 'mill', 'pump', 'weir']

test.describe('the kinds of locations', () => {
  test('have a button each, with a name of their own', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await expect(kinds(page)).toHaveCount(4)
    const names = await kinds(page).evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label')),
    )
    expect(names).toEqual(['Gauges', 'mill', 'Weirs', 'Other locations'])
  })

  test('are one tab stop with the arrow keys inside', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await page.getByRole('button', { name: 'Show locations' }).focus()
    await page.keyboard.press('Tab')
    await expect(kind(page, 'Gauges')).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(kind(page, 'mill')).toBeFocused()
    await page.keyboard.press('Space')
    await expect(kind(page, 'mill')).toHaveAttribute('aria-pressed', 'false')
    await page.keyboard.press('Tab')
    await expect(
      page.getByRole('button', { name: 'Kinds and selected locations' }),
    ).toBeFocused()
  })

  test('are the same in the menu, which stores the same choice', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await page
      .getByRole('button', { name: 'Kinds and selected locations' })
      .click()
    await page
      .getByRole('list', { name: 'Locations legend' })
      .getByRole('button', { name: 'Weirs' })
      .click()
    await expect(kind(page, 'Weirs')).toHaveAttribute('aria-pressed', 'false')
  })

  test('take their locations off the map', async ({ mount, page }) => {
    await mount(story)
    await lookAt(page, [4.75, 52], 7)
    await expect.poll(() => getDrawn(page)).toEqual(near)

    await kind(page, 'Weirs').click()
    // The areas and the lines
    await kind(page, 'Other locations').click()
    await expect.poll(() => getDrawn(page)).toEqual(['bridge', 'mill', 'pump'])
  })
})

test.describe('the label', () => {
  test('is only there while something is filtered', async ({ mount, page }) => {
    await mount(story)
    await expect(kinds(page)).toHaveCount(4)
    await expect(label(page)).toHaveCount(0)

    await chip(page, 'Warning').click()
    await expect(label(page)).toHaveAccessibleName('Level Warning · 1 of 5')

    await page
      .locator('.map-filter-label')
      .getByRole('button', { name: 'Clear the level' })
      .click()
    await expect(label(page)).toHaveCount(0)
    await expect(chip(page, 'Warning')).toHaveAttribute('aria-pressed', 'false')
  })

  test('warns of hidden crossings, which only showing them takes away', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await kind(page, 'Gauges').click()
    await expect(label(page)).toHaveAccessibleName('2 crossings hidden')

    await chip(page, 'Warning').click()
    await expect(label(page)).toHaveAccessibleName(
      '2 crossings hidden · Level Warning · 1 of 5',
    )
    // Clears the level, not the warning
    await chip(page, 'Warning').click()
    await expect(label(page)).toHaveAccessibleName('2 crossings hidden')

    await kind(page, 'Gauges').click()
    await expect(label(page)).toHaveCount(0)
  })

  test('has a panel with each cause and its own way back', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await chip(page, 'Warning').click()
    await kind(page, 'Gauges').click()
    await kind(page, 'mill').click()
    await label(page).click()

    await expect(cause(page)).toHaveText([
      /Level Warning: the others are dimmed/,
      /Gauges off, 2 with a crossing/,
      /mill off, 1 with a crossing/,
    ])
    await expectNoViolations(page)

    // The focus stays in the panel when a button goes with its cause
    await page.getByRole('button', { name: 'Show Gauges' }).click()
    await expect(cause(page)).toHaveCount(2)
    await expect(kind(page, 'Gauges')).toHaveAttribute('aria-pressed', 'true')
    expect(
      await page.evaluate(
        () => !!document.activeElement?.closest('.map-filter-label__panel'),
      ),
    ).toBe(true)

    await page.getByRole('button', { name: 'Show all' }).click()
    await expect(label(page)).toHaveCount(0)
    for (const button of await kinds(page).all()) {
      await expect(button).toHaveAttribute('aria-pressed', 'true')
    }
  })

  test('warns while the locations are off', async ({ mount, page }) => {
    await mount(story)
    await page.getByRole('button', { name: 'Show locations' }).click()
    await expect(label(page)).toHaveAccessibleName('5 crossings hidden')

    await label(page).click()
    await cause(page).getByRole('button', { name: 'Show locations' }).click()
    await expect(label(page)).toHaveCount(0)
  })

  test('warns while a box is drawn in place of the control', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await kind(page, 'Gauges').click()
    await page.getByRole('button', { name: 'Draw a box' }).click()
    await expect(kinds(page)).toHaveCount(0)
    await expect(label(page)).toHaveAccessibleName('2 crossings hidden')
  })

  test('names the zoom range only as the cause of a hidden crossing', async ({
    mount,
    page,
  }) => {
    await mount('spatialdisplay/SpatialDisplay/ZoomRange')
    await expect(label(page)).toHaveAccessibleName('2 crossings hidden')
    await label(page).click()
    await expect(cause(page)).toHaveText([/Not shown at this zoom, 2/])

    await cause(page).getByRole('button', { name: 'Zoom' }).click()
    await expect(label(page)).toHaveCount(0)
    expect((await getCamera(page)).zoom).toBeCloseTo(12, 5)
  })
})

test.describe('a level', () => {
  test('dims the others, and hides them only when asked', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await lookAt(page, [4.75, 52], 7)
    await chip(page, 'Warning').click()
    // Those that are dimmed are on the map, and can be clicked
    await expect.poll(() => getDrawn(page)).toEqual(near)
    await expect(offMap(page)).toHaveCount(0)

    await overview(page).getByRole('switch').click()
    await expect.poll(() => getDrawn(page)).toEqual(['weir'])
    await expect(label(page)).toHaveAccessibleName(
      '4 crossings hidden · Level Warning · 1 of 5',
    )

    // One choice, in two places
    await label(page).click()
    const hideOthers = page.locator('.map-filter-label__panel [role=switch]')
    await expect(hideOthers).toBeChecked()
    await hideOthers.click()
    await expect(overview(page).getByRole('switch')).not.toBeChecked()
    await expect.poll(() => getDrawn(page)).toEqual(near)
  })

  test('without an icon has a mark around its locations', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await lookAt(page, [4.75, 52], 7)
    const getMarked = () =>
      page.evaluate(() => {
        const map = (window as unknown as StoryWindow).storyMap
        const layers = map.getLayersOrder().filter((id) => id.includes('mark'))
        return layers.length === 0
          ? []
          : map
              .queryRenderedFeatures({ layers })
              .map(({ properties }) => properties.locationId)
      })
    await expect.poll(() => getDrawn(page)).toEqual(near)
    expect(await getMarked()).toEqual([])

    await chip(page, 'Flood').click()
    await expect.poll(getMarked).toEqual(['pump'])
  })

  test('is still said at "All nodes", where it can be cleared', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await chip(page, 'Warning').click()
    await overview(page).getByRole('button', { name: 'All nodes' }).click()
    await expect(overview(page)).toContainText('Map filtered: Level Warning')

    await overview(page)
      .getByRole('button', { name: 'Clear the level' })
      .click()
    await expect(overview(page)).not.toContainText('Map filtered')
    await expect(label(page)).toHaveCount(0)
  })

  test('changes the map without sending the locations again', async ({
    mount,
    page,
  }) => {
    await mount('spatialdisplay/SpatialDisplay/ManyLocations')
    await lookAt(page, [5, 51.5], 7)
    await expect
      .poll(async () => (await getDrawn(page)).length)
      .toBeGreaterThan(3000)
    await page.evaluate(() => {
      const target = window as unknown as StoryWindow
      target.sent = 0
      const sources = Object.keys(target.storyMap.getStyle().sources)
      for (const id of sources) {
        const source = target.storyMap.getSource(id) as unknown as Record<
          string,
          (...args: unknown[]) => unknown
        >
        for (const name of ['setData', 'updateData']) {
          const send = source[name]
          if (!send) continue
          source[name] = (...args) => {
            target.sent++
            return send.apply(source, args)
          }
        }
      }
    })

    await chip(page, 'Warning').click()
    await expect(label(page)).toHaveAccessibleName(/500 of 500$/)
    await overview(page).getByRole('switch').click()
    await expect.poll(async () => (await getDrawn(page)).length).toBe(500)
    await kinds(page).first().click()
    await expect(label(page)).toHaveAccessibleName(/crossings hidden/)

    expect(
      await page.evaluate(() => (window as unknown as StoryWindow).sent),
    ).toBe(0)
  })
})

test.describe('the map', () => {
  test('stays when the location of a pressed row can be seen', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await lookAt(page, [4.75, 52], 7)
    const before = await getCamera(page)
    await row(page, 'Weir').click()
    await expect(page.locator('.maplibregl-marker')).toHaveCount(1)
    await page.waitForTimeout(300)
    expect(await getCamera(page)).toEqual(before)
  })

  test('moves to one that cannot, at the same zoom and only that far', async ({
    mount,
    page,
  }) => {
    await mount(story)
    await lookAt(page, [4.75, 52], 7)
    await row(page, 'Harbour').click()

    const marker = page.locator('.maplibregl-marker')
    await expect(marker).toBeInViewport({ ratio: 1 })
    await expect.poll(async () => (await getCamera(page)).isMoving).toBe(false)
    const { zoom, lng, lat } = await getCamera(page)
    expect(zoom).toBeCloseTo(7, 5)
    expect(lat).toBeCloseTo(52, 1)
    // At the edge where it came from, not in the middle
    expect(lng).toBeLessThan(39)
  })

  test('jumps for who prefers less motion', async ({ mount, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await mount(story)
    await lookAt(page, [4.75, 52], 7)
    await page.evaluate(() => {
      const target = window as unknown as StoryWindow
      target.sent = 0
      const seen = new Set<number>()
      target.storyMap.on('move', () => {
        target.sent = seen.add(target.storyMap.getCenter().lng).size
      })
    })
    await row(page, 'Harbour').click()
    await expect
      .poll(async () => (await getCamera(page)).lng)
      .toBeGreaterThan(20)
    await page.waitForTimeout(300)
    // At once, or in two steps when the chart takes a part of the map
    expect(
      await page.evaluate(() => (window as unknown as StoryWindow).sent),
    ).toBeLessThanOrEqual(2)
  })

  test('stays when the overview refreshes', async ({ mount, page }) => {
    await mount(story)
    await lookAt(page, [4.75, 52], 7)
    await row(page, 'Harbour').click()
    await expect
      .poll(async () => (await getCamera(page)).lng)
      .toBeGreaterThan(20)
    await lookAt(page, [4.75, 52], 7)
    const before = await getCamera(page)

    await page.getByRole('button', { name: 'New crossing' }).click()
    await expect(overview(page)).toContainText('6 locations')
    await page.waitForTimeout(300)
    expect(await getCamera(page)).toEqual(before)
  })
})

test.describe('the bar', () => {
  for (const width of [1280, 1000, 820]) {
    test(`stays on one row with a filter at ${width} px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await mount(story)
      const bar = page.locator('.mapcomponent__controls-container')
      const getHeight = async () => (await bar.boundingBox())!.height
      // The chart opens next to the map, or over it when that is narrow
      if (width === 1280) await row(page, 'Weir').click()
      await expect(kinds(page).first()).toBeVisible()
      const before = await getHeight()
      expect(before).toBeLessThan(70)

      await chip(page, 'Warning').click()
      await expect(label(page)).toBeVisible()
      expect(await getHeight()).toBe(before)

      await overview(page).getByRole('switch').click()
      await expect(label(page)).toHaveAccessibleName(/^4 crossings hidden/)
      expect(await getHeight()).toBe(before)
    })
  }

  test('leaves the credits of the map readable on a phone', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await mount(story)
    await chip(page, 'Warning').click()
    await expect(label(page)).toBeVisible()

    const button = page.locator('.maplibregl-ctrl-attrib-button')
    const text = page.locator('.maplibregl-ctrl-attrib-inner')
    await expect(button).toBeVisible()
    await expect(text).toBeHidden()
    const bar = (await page
      .locator('.mapcomponent__controls-container')
      .boundingBox())!
    expect((await button.boundingBox())!.x).toBeGreaterThanOrEqual(
      bar.x + bar.width - 8,
    )

    await button.click()
    await expect(text).toHaveText('© Map data contributors © Map style makers')
    // Nothing lies over any part of it
    expect(
      await text.evaluate((element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect()
        const y = (top + bottom) / 2
        return [left + 2, (left + right) / 2, right - 2].every((x) =>
          element.contains(document.elementFromPoint(x, y)),
        )
      }),
    ).toBe(true)
  })

  for (const theme of ['light', 'dark']) {
    test(`has a line of its own on a phone, ${theme}`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await mount(story, { theme })
      await chip(page, 'Warning').click()
      await overview(page).getByRole('switch').click()

      await expect(label(page)).toHaveText(/^4 crossings hidden/)
      await expect(label(page)).toHaveAccessibleName(
        '4 crossings hidden · Level Warning · 1 of 5',
      )
      await expectNoViolations(page)
    })

    test(`is readable with a kind off, ${theme}`, async ({ mount, page }) => {
      await mount(story, { theme })
      await kind(page, 'Gauges').click()
      await expect(label(page)).toBeVisible()
      await expectNoViolations(page)
    })
  }
})

test('a map without the control leaves the kinds that were switched off', async ({
  mount,
  page,
}) => {
  await mount(story)
  await kind(page, 'Weirs').click()
  const toggle = page.getByRole('button', { name: 'Toggle the control' })
  await toggle.click()
  await expect(kinds(page)).toHaveCount(0)
  await chip(page, 'Warning').click()
  await overview(page).getByRole('switch').click()
  await label(page).click()
  await page.getByRole('button', { name: 'Show all' }).click()
  await expect(label(page)).toHaveCount(0)
  await toggle.click()
  await expect(kind(page, 'Weirs')).toHaveAttribute('aria-pressed', 'false')
  await expect(kind(page, 'Gauges')).toHaveAttribute('aria-pressed', 'true')
})

test('a crossing gets the place of a location without one, whatever the level', async ({
  mount,
  page,
}) => {
  await mount('spatialdisplay/SpatialDisplay/Crowded')
  await lookAt(page, [4.25, 52], 7)
  const highest = ['dam', 'pier', 'sluice']
  await expect.poll(() => getDrawn(page)).toEqual(highest)

  // Gate matches this level, and Sluice, which crosses, does not
  await chip(page, 'No precipitation').click()
  await expect(chip(page, 'No precipitation')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.waitForTimeout(700)
  expect(await getDrawn(page)).toEqual(highest)

  // Quay matches this one, and Pier has a higher crossing
  await chip(page, 'No precipitation').click()
  await chip(page, 'Watch').click()
  await page.waitForTimeout(700)
  expect(await getDrawn(page)).toEqual(highest)
})

/**
 * Waits until the toolbar has been the same for some frames. After a resize the
 * bar of the locations and the tools of the map take turns to measure, so it
 * can still be as it was, or be between two forms. Frames, not time: a busy
 * machine draws them late.
 */
const toolbarSettles = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let last = ''
        let same = 0
        const check = () => {
          const probe = document.querySelector('.locations-map-bar__probe')!
          const row = probe.parentElement!
          const tools = document.querySelector('.map-toolbar-tools')!
          const now = [row.clientWidth, tools.clientWidth, row.outerHTML].join()
          same = now === last ? same + 1 : 0
          last = now
          if (same < 10) requestAnimationFrame(check)
          else resolve()
        }
        requestAnimationFrame(check)
      }),
  )

test('the kinds in the toolbar do not depend on what was there before', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 700 })
  await mount('spatialdisplay/SpatialDisplay/Toolbar')
  await expect(page.locator('.map-toolbar-tools')).toBeVisible()
  await expect(chip(page, 'Warning')).toBeVisible()
  const resize = async (width: number) => {
    await page
      .getByTestId('map-host')
      .evaluate((host, width) => (host.style.width = `${width}px`), width)
    await toolbarSettles(page)
  }
  // There is room for the kinds when the credits of the map are a button
  for (const width of [420, 460, 500, 520]) {
    for (const start of [900, 360]) {
      await resize(start)
      await resize(width)
      const from = `${width}px, from ${start}px`
      await expect(kinds(page), from).toHaveCount(4)
      await chip(page, 'Warning').click()
      await expect(label(page)).toBeVisible()
      await chip(page, 'Warning').click()
      await expect(label(page)).toHaveCount(0)
      await toolbarSettles(page)
      await expect(kinds(page), `${from}, cleared`).toHaveCount(4)
    }
  }
})
