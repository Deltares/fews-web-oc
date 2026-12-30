import { expect, test, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { expectNoViolations } from './axe'
import { mockDashboardWebService } from './dashboardMocks'

const story = 'dashboard/DashboardDisplay/Panels'
const phone = { width: 390, height: 780, map: true, density: 'touch' }
const names = {
  chart: 'River overview · Charts',
  dynamicReport: 'River overview · Dynamic report',
  report: 'Bulletin',
  map: 'Coast',
}
const inOrder = [names.chart, names.dynamicReport, names.report, names.map]

/** Not the empty copy of the grid, which only measures */
const dashboard = (page: Page) =>
  page.locator('.dashboard-area:not(.dashboard-probe)')
const container = (page: Page) =>
  dashboard(page).locator('> .dashboard-container')
const cards = (page: Page) =>
  container(page).locator('> .dashboard-panel:not(.dashboard-panel--enlarged)')

const getBoxes = (page: Page) =>
  cards(page).evaluateAll((all) =>
    all.map((card) => {
      const { x, y, width, height } = card.getBoundingClientRect()
      return { x, y, width, height }
    }),
  )
const isColumn = async (page: Page) =>
  (await container(page).getAttribute('data-column')) !== null
const getScroll = (page: Page) =>
  container(page).evaluate((element) => element.scrollTop)
const scrollTo = (page: Page, top: number) =>
  container(page).evaluate((element, y) => {
    element.scrollTop = y
  }, top)

/** The top of a panel, from the top of the dashboard */
async function getTop(page: Page, index: number) {
  const area = (await dashboard(page).boundingBox())!
  return Math.round((await getBoxes(page))[index].y - area.y)
}

/** Under each other, all as wide as the dashboard, in this order */
async function expectColumn(page: Page, least = 240) {
  await expect.poll(() => isColumn(page)).toBe(true)
  const area = (await container(page).boundingBox())!
  const boxes = await getBoxes(page)
  expect(boxes).toHaveLength(4)
  for (const [index, box] of boxes.entries()) {
    expect(Math.round(box.width)).toBe(
      await container(page).evaluate((element) => element.clientWidth),
    )
    expect(Math.round(box.x)).toBe(Math.round(area.x))
    expect(box.height).toBeGreaterThanOrEqual(least)
    if (index > 0) {
      const former = boxes[index - 1]
      expect(Math.round(box.y - former.y - former.height)).toBe(4)
    }
  }
}

/**
 * The column with all that gives the panels their heights: the names, the
 * reports and the time slider, which comes later and takes room below them
 */
async function expectSettledColumn(page: Page) {
  await expectColumn(page)
  await expect(
    page.getByRole('button', { name: 'Next time step' }),
  ).toBeVisible()
  await expect(cards(page).getByRole('heading', { level: 2 })).toHaveCount(4)
  await expect(async () => {
    const before = await getBoxes(page)
    await page.waitForTimeout(250)
    expect(await getBoxes(page)).toEqual(before)
  }).toPass()
}

const areas = (rows: string) =>
  `.dashboard-container { grid-template-areas: ${rows}; }`
const columns = (count: number) =>
  `.dashboard-container { grid-template-columns: repeat(${count}, 1fr); }`

const grids: Record<string, { css: string; column: number[] }> = {
  'one column': {
    css: columns(1) + areas("'a' 'b' 'c' 'd'"),
    column: [],
  },
  'two columns': {
    css: columns(2) + areas("'a b' 'c d'"),
    column: [320, 390, 600],
  },
  'three columns': {
    css: columns(3) + areas("'a a a' 'b c d'"),
    column: [320, 390, 600, 767],
  },
  'four columns': {
    css: columns(4) + areas("'a b c d'"),
    column: [320, 390, 600, 767],
  },
}

test.describe('the panels in one column', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 844 })
  })

  for (const [name, { css, column }] of Object.entries(grids)) {
    test(`with a grid of ${name}: at ${column.join(', ') || 'no'} px`, async ({
      mount,
      page,
    }) => {
      await mockDashboardWebService(page, { css })
      const component = await mount(story, { ...phone, width: 820 })
      await expect(cards(page)).toHaveCount(4)
      for (const width of [820, 767, 600, 390, 320, 820]) {
        await component.update({ ...phone, width })
        await expect
          .poll(async () =>
            Math.round((await dashboard(page).boundingBox())!.width),
          )
          .toBeLessThanOrEqual(width)
        await expect
          .poll(() => isColumn(page), `one column at ${width} px`)
          .toBe(column.includes(width))
        if (column.includes(width)) await expectColumn(page)
        // Nothing of the empty copy where it is not needed
        await expect(page.locator('.dashboard-probe')).toHaveCount(
          width < 768 ? 1 : 0,
        )
      }
    })
  }

  // Two such panels next to each other are cut off on a phone
  for (const [columnsOfGrid, column] of [
    ['repeat(2, minmax(300px, 1fr))', [320, 360, 600]],
    ['300px 300px', [320, 360, 600, 700]],
    // Below each other they fit, until a column makes them wider
    ['300px', [600, 700]],
    // Wide enough, but the second one is out of reach
    ['400px 400px', [320, 360, 600, 700]],
  ] as const) {
    test(`with columns of ${columnsOfGrid}: the same after a resize as when it is opened`, async ({
      mount,
      page,
    }) => {
      const isOneColumn = columnsOfGrid === '300px'
      const css = `.dashboard-container { grid-template-columns: ${columnsOfGrid}; }
        ${areas(isOneColumn ? "'a' 'b' 'c' 'd'" : "'a b' 'c d'")}`
      await mockDashboardWebService(page, { css })
      const expectAt = async (width: number, how: string) => {
        await expect
          .poll(() => isColumn(page), `${how} ${width} px`)
          .toBe((column as readonly number[]).includes(width))
      }
      const widths = [320, 360, 600, 700]
      for (const width of widths) {
        const component = await mount(story, { ...phone, width })
        await expect(cards(page)).toHaveCount(4)
        await expectAt(width, 'opened at')
        await component.unmount()
      }
      const component = await mount(story, { ...phone, width: 320 })
      await expect(cards(page)).toHaveCount(4)
      for (const width of [...widths, ...widths.toReversed()]) {
        await component.update({ ...phone, width })
        await expect
          .poll(async () => (await dashboard(page).boundingBox())!.width)
          .toBeGreaterThan(width - 20)
        await page.waitForTimeout(100)
        await expectAt(width, 'resized to')
      }
    })
  }

  test('a grid of wide columns that scrolls itself stays a grid', async ({
    mount,
    page,
  }) => {
    const css = `.dashboard-container {
        grid-template-columns: 400px 400px;
        overflow: auto;
      }
      ${areas("'a b' 'c d'")}`
    await mockDashboardWebService(page, { css })
    const component = await mount(story, phone)
    await expect(cards(page)).toHaveCount(4)
    await expect(cards(page).first()).toBeVisible()
    expect(await isColumn(page)).toBe(false)
    // The second column can be reached
    await cards(page).nth(1).scrollIntoViewIfNeeded()
    const area = (await container(page).boundingBox())!
    const [, second] = await getBoxes(page)
    expect(second.x).toBeLessThan(area.x + area.width)
    await component.update({ ...phone, width: 700 })
    await page.waitForTimeout(100)
    expect(await isColumn(page)).toBe(false)
  })

  test('the phone rules of the organisation go before it', async ({
    mount,
    page,
  }) => {
    const css = `${grids['two columns'].css}
      @media (max-width: 600px) {
        .dashboard-container {
          grid-template-columns: 1fr;
          grid-template-rows: repeat(4, 300px);
          grid-template-areas: 'd' 'c' 'b' 'a';
          overflow: auto;
        }
      }`
    await page.setViewportSize({ width: 430, height: 844 })
    await mockDashboardWebService(page, { css })
    await mount(story, phone)
    await expect(cards(page)).toHaveCount(4)
    await expect(cards(page).first()).toBeVisible()
    expect(await isColumn(page)).toBe(false)
    // In their order and with their heights
    const boxes = await getBoxes(page)
    expect(boxes[3].y).toBeLessThan(boxes[0].y)
    expect(boxes.map(({ height }) => Math.round(height))).toEqual([
      300, 300, 300, 300,
    ])

    // Without a rule for this width it is a column
    await page.setViewportSize({ width: 700, height: 844 })
    await expectColumn(page)
    await page.setViewportSize({ width: 430, height: 844 })
    await expect.poll(() => isColumn(page)).toBe(false)
  })

  test('nothing of the style sheet has an effect in it', async ({
    mount,
    page,
  }) => {
    const css = `
      .dashboard-container {
        display: grid !important;
        grid-template-columns: repeat(3, 1fr) !important;
        grid-template-areas: 'd d d' 'a b c' !important;
        grid-auto-columns: 200px;
        gap: 30px !important;
        overflow: hidden !important;
      }
      .dashboard-container > .dashboard-panel {
        width: 60% !important;
        max-height: 100px !important;
        margin: 12px !important;
        order: -1 !important;
      }
      .dashboard-container > .dashboard-panel:nth-of-type(1) {
        grid-column: 2 / span 4 !important;
        position: absolute !important;
      }
      .dashboard-container > .dashboard-panel:nth-of-type(4) {
        grid-column: 1 / -1 !important;
        order: -2 !important;
      }`
    await mockDashboardWebService(page, { css })
    await mount(story, phone)
    await expect(cards(page)).toHaveCount(4)
    await expectSettledColumn(page)
    await scrollTo(page, 400)
    expect(await getScroll(page)).toBe(400)
  })

  test('a style sheet of which the rules cannot be read is measured too', async ({
    mount,
    page,
  }) => {
    // As one from another origin without CORS
    await page.addInitScript(() => {
      const rules = Object.getOwnPropertyDescriptor(
        CSSStyleSheet.prototype,
        'cssRules',
      )!
      Object.defineProperty(CSSStyleSheet.prototype, 'cssRules', {
        ...rules,
        get(this: CSSStyleSheet) {
          if (this.href?.includes('story-dashboard')) {
            throw new DOMException('Not allowed', 'SecurityError')
          }
          return rules.get!.call(this)
        },
      })
    })
    await page.reload()
    await mockDashboardWebService(page)
    const component = await mount(story, phone)
    await expect(cards(page)).toHaveCount(4)
    await expectColumn(page)
    await component.update({ ...phone, width: 820 })
    await expect.poll(() => isColumn(page)).toBe(false)
  })

  test('the grid is never seen before it', async ({ mount, page }) => {
    // The widths of the panels in every frame
    await page.addInitScript(() => {
      const widths = new Set<number>()
      Object.assign(window, { seenWidths: widths })
      const look = () => {
        const panels = document.querySelectorAll(
          '.dashboard-area:not(.dashboard-probe) > .dashboard-container .dashboard-panel',
        )
        for (const panel of panels) {
          widths.add(Math.round(panel.getBoundingClientRect().width))
        }
        requestAnimationFrame(look)
      }
      requestAnimationFrame(look)
    })
    await page.reload()
    await mockDashboardWebService(page)
    await mount(story, phone)
    await expectColumn(page)
    const seen = await page.evaluate(() => [
      ...(window as unknown as { seenWidths: Set<number> }).seenWidths,
    ])
    expect(seen).toHaveLength(1)
    expect(seen[0]).toBeGreaterThan(360)
  })

  test('the panels are the same ones in the grid and in the column', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page)
    const component = await mount(story, { ...phone, width: 820 })
    const canvas = page.locator('canvas.maplibregl-canvas')
    await expect(canvas).toHaveCount(1)
    await canvas.evaluate((element) => element.setAttribute('data-same', ''))
    await component.update({ ...phone, width: 390 })
    await expectColumn(page)
    await expect(canvas).toHaveCount(1)
    await expect(canvas).toHaveAttribute('data-same')
    await component.update({ ...phone, width: 820 })
    await expect.poll(() => isColumn(page)).toBe(false)
    await expect(canvas).toHaveAttribute('data-same')
  })

  test('the keyboard goes through the panels in the order of the configuration', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page)
    await mount(story, phone)
    await expectSettledColumn(page)
    const names = await cards(page).evaluateAll((all) =>
      all.map((card) => card.querySelector('h2')?.textContent?.trim()),
    )
    expect(names).toEqual(inOrder)
    const visited: number[] = []
    await container(page)
      .focus()
      .catch(() => undefined)
    for (let step = 0; step < 60; step++) {
      await page.keyboard.press('Tab')
      const index = await cards(page).evaluateAll((all) =>
        all.findIndex((card) => card.contains(document.activeElement)),
      )
      if (index >= 0 && visited.at(-1) !== index) visited.push(index)
    }
    expect(visited.slice(0, 4)).toEqual([0, 1, 2, 3])
    await expectNoViolations(page)
  })
})

test.describe('the heights in the column', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 430, height: 844 })
  })

  test('by what the panels show, with a piece of the next one', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page, { reportLines: 12 })
    await mount(story, phone)
    await expectColumn(page)
    const area = (await dashboard(page).boundingBox())!.height
    const height = async (index: number) => (await getBoxes(page))[index].height
    // A chart and a map about half of the area
    for (const index of [0, 3]) {
      const share = (await height(index)) / area
      expect(share).toBeGreaterThan(0.4)
      expect(share).toBeLessThan(0.55)
    }
    // A report by its content: nothing of it scrolls in its panel
    const report = cards(page).nth(1)
    await expect.poll(() => height(1)).toBeGreaterThan(400)
    expect(await height(1)).toBeLessThanOrEqual(area - 48)
    await expect(report.getByText('All rivers').first()).toBeVisible()

    // Wherever a panel starts at the top, a piece of the next one is to be seen
    for (const index of [0, 1, 2]) {
      const boxes = await getBoxes(page)
      await scrollTo(page, boxes[index].y - boxes[0].y)
      const bottom = (await getTop(page, index)) + (await height(index))
      expect(bottom).toBeLessThanOrEqual(area - 40)
    }
  })

  test('a panel with two charts is so high that both can be read', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page, { charts: { charts: 2 } })
    await mount(story, phone)
    await expectColumn(page)
    const plots = cards(page).first().locator('.chart-v5')
    await expect(plots).toHaveCount(2)
    const area = (await dashboard(page).boundingBox())!.height
    await expect
      .poll(async () => (await getBoxes(page))[0].height)
      .toBeGreaterThan(area / 2)
    for (const plot of await plots.all()) {
      await expect
        .poll(async () => (await plot.boundingBox())!.height)
        .toBeGreaterThanOrEqual(200)
    }
    // Up to a limit: the next panel is still there at the bottom
    expect((await getBoxes(page))[0].height).toBeLessThanOrEqual(area - 48)
  })

  test('the time slider stays below it', async ({ mount, page }) => {
    await mockDashboardWebService(page)
    const component = await mount(story, phone)
    await expectSettledColumn(page)
    const slider = component.getByRole('button', { name: 'Next time step' })
    const before = await slider.boundingBox()
    await scrollTo(page, 500)
    expect(await slider.boundingBox()).toEqual(before)
    await expect(slider).toBeInViewport()
  })
})

test.describe('the place in the column', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 900 })
    await mockDashboardWebService(page)
  })

  test('is the same after enlarging, with the button and with Escape', async ({
    mount,
    page,
  }) => {
    const component = await mount(story, phone)
    await expectSettledColumn(page)
    await scrollTo(page, 300)
    const report = cards(page).nth(1)
    const enlarge = report.getByRole('button', { name: /^Enlarge / })
    const restore = component.getByRole('button', { name: /^Restore / })
    for (const back of ['button', 'Escape']) {
      await enlarge.click()
      await expect(restore).toBeFocused()
      const large = (await component
        .locator('.dashboard-panel--enlarged')
        .boundingBox())!
      const area = (await dashboard(page).boundingBox())!
      expect(Math.round(large.height)).toBe(Math.round(area.height))
      expect(Math.round(large.width)).toBe(Math.round(area.width))
      if (back === 'button') await restore.click()
      else await page.keyboard.press('Escape')
      await expect(enlarge).toBeFocused()
      expect(await getScroll(page)).toBe(300)
      await expectColumn(page)
    }
  })

  test('is the same after the full display and back', async ({
    mount,
    page,
  }) => {
    const component = await mount('dashboard/DashboardDisplay/FullDisplay', {
      ...phone,
      width: 390,
    })
    await expectSettledColumn(page)
    await scrollTo(page, 500)
    await page.waitForTimeout(100)
    const top = await getTop(page, 2)
    const report = cards(page).nth(2)
    // The button is in the menu until the report says that it needs less
    const button = report.getByRole('button', { name: /in full display$/ })
    await expect(button).toBeVisible()
    await button.click()
    await expect(page.getByText('Full display', { exact: true })).toBeVisible()
    await component.getByRole('button', { name: 'Browser back' }).click()
    await expectColumn(page)
    await expect.poll(() => getTop(page, 2)).toBe(top)
  })

  test('is the same panel after the phone is turned, and turned back', async ({
    mount,
    page,
  }) => {
    const component = await mount(story, phone)
    await expectSettledColumn(page)
    await scrollTo(page, 330)
    await page.waitForTimeout(100)
    const top = await getTop(page, 1)
    // On its side the grid of two columns has room
    await component.update({ ...phone, width: 844, height: 330 })
    await expect.poll(() => isColumn(page)).toBe(false)
    await component.update({ ...phone, width: 390, height: 780 })
    await expectColumn(page)
    await expect.poll(() => getTop(page, 1)).toBe(top)

    // A smaller phone on its side is still too narrow for it
    await component.update({ ...phone, width: 600, height: 330 })
    await expect
      .poll(async () => Math.round((await getBoxes(page))[3].height))
      .toBe(200)
    await expectColumn(page, 200)
    const area = (await dashboard(page).boundingBox())!
    expect(await getTop(page, 1)).toBeLessThanOrEqual(0)
    expect(await getTop(page, 2)).toBeGreaterThan(0)
    // No panel is lower than it can be read, nor much higher than the window
    for (const { height } of await getBoxes(page)) {
      expect(height).toBeLessThanOrEqual(Math.max(240, area.height))
    }
    await component.update({ ...phone, width: 390, height: 780 })
    await expect.poll(() => getTop(page, 1)).toBe(top)
  })

  test('does not count a panel that the style sheet hides', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page, {
      reportLines: 12,
      css: `${grids['two columns'].css}
        .dashboard-container > .dashboard-panel:nth-of-type(1) { display: none; }`,
    })
    const component = await mount(story, { ...phone, height: 480 })
    await expect.poll(() => isColumn(page)).toBe(true)
    await expect(
      component.getByRole('button', { name: 'Next time step' }),
    ).toBeVisible()
    await expect(cards(page).first()).toBeHidden()
    await expect(cards(page).nth(3).getByRole('heading')).toBeAttached()
    await page.waitForTimeout(500)
    const [, first, second] = await getBoxes(page)
    await scrollTo(page, second.y - first.y + 10)
    await page.waitForTimeout(100)
    expect(await getTop(page, 2)).toBe(-10)
    // The panels get other heights
    await component.update({ ...phone, height: 560 })
    await page.waitForTimeout(300)
    await expect.poll(() => getTop(page, 2)).toBe(-10)
  })

  test('another dashboard starts at its first panel', async ({
    mount,
    page,
  }) => {
    const component = await mount(story, phone)
    await expectSettledColumn(page)
    await scrollTo(page, 330)
    await component.update({ ...phone, dashboardId: 'another-dashboard' })
    await expect.poll(() => getScroll(page)).toBe(0)
  })
})

type Point = { x: number; y: number }

/** Fingers that move together over the page, and rest before they lift */
async function drag(page: Page, from: Point[], move: Point) {
  const session = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', share = 0) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        type === 'touchEnd'
          ? []
          : from.map(({ x, y }, id) => ({
              x: x + move.x * share,
              y: y + move.y * share,
              id,
            })),
    })
  await send('touchStart')
  for (let step = 1; step <= 12; step++) {
    await send('touchMove', step / 12)
    await page.waitForTimeout(16)
  }
  await page.waitForTimeout(200)
  await send('touchEnd')
  await session.detach()
}

test.describe('with a finger', () => {
  test.use({ hasTouch: true })

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 430, height: 844 })
    await mockDashboardWebService(page, { charts: { charts: 1 } })
  })

  // The map of the story
  const getCenter = (page: Page) =>
    page.evaluate(() => {
      const { storyMap } = window as unknown as { storyMap: MapLibreMap }
      const { lng, lat } = storyMap.getCenter()
      return `${lng.toFixed(5)} ${lat.toFixed(5)}`
    })
  const waitForMap = (page: Page) =>
    page.waitForFunction(() => 'storyMap' in window)

  test('a chart scrolls the page', async ({ mount, page }) => {
    await mount(story, phone)
    await expectSettledColumn(page)
    const chart = cards(page).first()
    await expect(chart.locator('.chart-v5')).toHaveCount(1)
    const box = (await chart.boundingBox())!
    await drag(page, [{ x: box.x + 200, y: box.y + box.height - 60 }], {
      x: 0,
      y: -200,
    })
    await expect.poll(() => getScroll(page)).toBeGreaterThan(100)
  })

  test('a map scrolls the page, and two fingers move the map', async ({
    mount,
    page,
  }) => {
    await mount(story, phone)
    await expectSettledColumn(page)
    const card = cards(page).nth(3)
    const canvas = card.locator('canvas.maplibregl-canvas')
    await expect(canvas).toBeVisible()
    await scrollTo(page, 10_000)
    await page.waitForTimeout(300)
    const scroll = await getScroll(page)
    await waitForMap(page)
    const center = await getCenter(page)
    const box = (await canvas.boundingBox())!
    const middle = { x: box.x + box.width / 2, y: box.y + 80 }

    const hint = card.locator('.maplibregl-cooperative-gesture-screen')
    await expect(hint).toHaveCSS('opacity', '0')
    await drag(page, [middle], { x: 0, y: 150 })
    // It goes away a second after the last move
    await expect(hint).toHaveCSS('opacity', '1')
    await expect(hint.locator('.maplibregl-mobile-message')).toBeVisible()
    await expect(hint.locator('.maplibregl-mobile-message')).toHaveText(
      'Use two fingers to move the map',
    )
    await expect.poll(() => getScroll(page)).toBeLessThan(scroll - 60)
    expect(await getCenter(page)).toBe(center)

    await scrollTo(page, 10_000)
    await page.waitForTimeout(300)
    await drag(page, [middle, { x: middle.x + 60, y: middle.y }], {
      x: -80,
      y: 60,
    })
    await expect.poll(() => getCenter(page)).not.toBe(center)
    expect(await getScroll(page)).toBe(scroll)
  })

  test('one finger moves the map when it is enlarged, and in a grid', async ({
    mount,
    page,
  }) => {
    const component = await mount(story, phone)
    await expectColumn(page)
    const card = cards(page).nth(3)
    const canvas = page.locator('canvas.maplibregl-canvas')
    await expect(canvas).toBeVisible()
    await card.getByRole('button', { name: 'Enlarge Coast' }).click()
    const large = component.locator('.dashboard-panel--enlarged')
    await expect(large).toHaveCount(1)
    await expect(
      large.locator('.maplibregl-cooperative-gesture-screen'),
    ).toHaveCount(0)
    await waitForMap(page)
    const center = await getCenter(page)
    const box = (await canvas.boundingBox())!
    // On a busy computer the first drag can come before the map is ready
    await expect(async () => {
      await drag(page, [{ x: box.x + 190, y: box.y + 120 }], { x: 0, y: 100 })
      expect(await getCenter(page)).not.toBe(center)
    }).toPass()

    await page.keyboard.press('Escape')
    await expect(
      card.locator('.maplibregl-cooperative-gesture-screen'),
    ).toHaveCount(1)
    await page.setViewportSize({ width: 900, height: 844 })
    await component.update({ ...phone, width: 820 })
    await expect.poll(() => isColumn(page)).toBe(false)
    await expect(
      page.locator('.maplibregl-cooperative-gesture-screen'),
    ).toHaveCount(0)
  })

  test('the wheel scrolls the page over a map, and zooms with Ctrl or ⌘', async ({
    mount,
    page,
  }) => {
    await mount(story, phone)
    await expectSettledColumn(page)
    const card = cards(page).nth(3)
    const canvas = card.locator('canvas.maplibregl-canvas')
    await expect(canvas).toBeVisible()
    await scrollTo(page, 10_000)
    await page.waitForTimeout(300)
    const scroll = await getScroll(page)
    const box = (await canvas.boundingBox())!
    await page.mouse.move(box.x + 190, box.y + 80)
    await page.mouse.wheel(0, -120)
    await expect.poll(() => getScroll(page)).toBeLessThan(scroll)
    await expect(card.locator('.maplibregl-desktop-message')).toHaveText(
      /^Use (Ctrl|⌘) \+ scroll to zoom the map$/,
    )
  })
})
