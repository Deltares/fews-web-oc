import { test, expect, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'
import { mockCharts, NOW, type ChartsMock } from './lowWindowMocks'

const layoutStory = 'layouts/DefaultLayout/Page'
const LONG_MODEL = 'Hochwasservorhersagemodell für das obere Einzugsgebiet'

const header = (page: Page) => page.locator('.weboc-app-bar').first()
const toolbar = (page: Page) =>
  page.locator('[data-name="ui-toolbar"].weboc-pane-header')
const runLine = (page: Page) => page.getByTestId('run-line').first()
const plot = (page: Page) =>
  page.locator('.chart-v5 .chart-container svg').first()
const chartsScroller = (page: Page) => page.locator(':has(> .chart-v5)').first()

const heightOf = (page: Page, get: (page: Page) => ReturnType<typeof plot>) =>
  get(page).evaluate((element) => element.getBoundingClientRect().height)

/** Whether the run line is in the row of the plot name and the buttons */
const isOneRow = (page: Page) =>
  page.evaluate(() => {
    const bar = document
      .querySelector('[data-name="ui-toolbar"].weboc-pane-header')!
      .getBoundingClientRect()
    const line = document
      .querySelector('[data-testid="run-line"]')!
      .getBoundingClientRect()
    const title = document
      .querySelector('.window-bar__title')!
      .getBoundingClientRect()
    return line.bottom <= bar.bottom + 1 && line.top < title.bottom - 4
  })

/** Parts of the toolbar and of the run line over each other, or cut off */
const getFaults = (page: Page) =>
  page.evaluate(() => {
    const faults: string[] = []
    const elements = [
      ...document.querySelectorAll<HTMLElement>(
        '[data-name="ui-toolbar"].weboc-pane-header button, [data-testid="run-line-t0"], [data-testid="run-line-age"], [data-testid="run-line-name"]',
      ),
    ].filter((element) => {
      const { width, height } = element.getBoundingClientRect()
      return (
        width > 1 &&
        height > 1 &&
        element.checkVisibility({ visibilityProperty: true })
      )
    })
    const nameOf = (element: HTMLElement) =>
      element.dataset.testid ??
      element.getAttribute('aria-label') ??
      element.textContent.trim()
    elements.forEach((element, index) => {
      const a = element.getBoundingClientRect()
      if (a.right > innerWidth + 1 || a.left < -1) {
        faults.push(`${nameOf(element)} is outside the window`)
      }
      if (/t0|age/.test(element.dataset.testid ?? '')) {
        if (element.scrollWidth > element.clientWidth + 1) {
          faults.push(`${nameOf(element)} is cut off`)
        }
      }
      for (const other of elements.slice(index + 1)) {
        if (element.contains(other) || other.contains(element)) continue
        const b = other.getBoundingClientRect()
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (x > 1 && y > 1) {
          faults.push(`${nameOf(element)} is over ${nameOf(other)}`)
        }
      }
    })
    return faults
  })

test.use({ reuseContext: false } as never)

type Mount = (story: string, props?: object) => Promise<unknown>

async function openCharts(
  mount: Mount,
  page: Page,
  options: ChartsMock & { layout?: string; path?: string } = {},
) {
  const { layout = 'framed', path = 'real-series', ...mocks } = options
  await page.clock.install({ time: NOW })
  await mockCharts(page, mocks)
  await mount(layoutStory, {
    start: `/topology/t/node/inland/${path}`,
    layout,
  })
  await expect(plot(page)).toBeVisible()
  await expect(page.getByTestId('run-line-t0').first()).toBeVisible()
}

const phone = { viewport: { width: 844, height: 390 }, hasTouch: true }

test.describe('on a phone on its side', () => {
  test.use({ ...phone, isMobile: true })

  for (const layout of ['classic', 'framed']) {
    test(`the first chart has the height (${layout})`, async ({
      mount,
      page,
    }) => {
      await openCharts(mount, page, { layout })
      await expect.poll(() => isOneRow(page)).toBe(true)
      expect(await heightOf(page, header)).toBe(44)
      await expect.poll(() => heightOf(page, plot)).toBeGreaterThan(190)
      expect(await getFaults(page)).toEqual([])
      // The whole chart is in view
      const box = (await page.locator('.chart-v5').first().boundingBox())!
      expect(box.y + box.height).toBeLessThanOrEqual(391)
    })
  }

  test('a single chart fills the height as well', async ({ mount, page }) => {
    await openCharts(mount, page, { charts: 1 })
    await expect.poll(() => heightOf(page, plot)).toBeGreaterThan(190)
  })

  test('the logo is in the navigation', async ({ mount, page }) => {
    await openCharts(mount, page)
    const logo = page.locator('.weboc-drawer-brand a')
    await expect(header(page).locator('a img')).toHaveCount(0)
    if (!(await logo.isVisible())) {
      await page.getByRole('button', { name: 'Toggle navigation' }).click()
    }
    await expect(logo).toBeVisible()
  })

  test('has no accessibility violations', async ({ mount, page }) => {
    await openCharts(mount, page)
    await expect.poll(() => isOneRow(page)).toBe(true)
    await expectNoViolations(page, '[data-name="ui-toolbar"].weboc-pane-header')
  })
})

for (const [width, height, least] of [
  [683, 325, 150],
  [1280, 480, 300],
]) {
  test(`with a mouse at ${width}x${height} there is one row`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await openCharts(mount, page)
    await expect.poll(() => isOneRow(page)).toBe(true)
    await expect.poll(() => heightOf(page, plot)).toBeGreaterThan(least)
    await expect(page.getByTestId('run-line-t0').first()).toBeVisible()
    await expect(page.getByTestId('run-line-age').first()).toBeVisible()
    expect(await getFaults(page)).toEqual([])
  })
}

test('the search is an icon that opens the search', async ({ mount, page }) => {
  await page.setViewportSize({ width: 1280, height: 480 })
  await openCharts(mount, page)
  await expect(page.locator('.app-bar-search')).toHaveCount(0)
  await header(page).getByRole('button', { name: 'Search' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test.describe('with long names in German', () => {
  for (const [width, height] of [
    [683, 325],
    [844, 390],
    [1280, 480],
  ]) {
    test(`T0 and the age stay at ${width}x${height}`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await openCharts(mount, page, {
        model: LONG_MODEL,
        plots: ['Pegel des oberen Einzugsgebiets mit Vorhersage', 'Unten'],
      })
      await page.getByTestId('german').dispatchEvent('click')
      await expect(page.getByTestId('run-line-age').first()).toContainText(
        /alt|vor|Std|h/,
      )
      await expect.poll(() => getFaults(page)).toEqual([])
      await expect(page.getByTestId('run-line-t0').first()).toBeVisible()
    })
  }
})

test('text of 200% has a row for the run line', async ({ mount, page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await openCharts(mount, page, { model: LONG_MODEL })
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
  await expect.poll(() => isOneRow(page)).toBe(false)
  await expect.poll(() => getFaults(page)).toEqual([])
  // Not a third row for the name of the plot
  const [name, buttons] = await Promise.all([
    page.locator('.window-bar__title').boundingBox(),
    page.getByRole('button', { name: 'Download time series' }).boundingBox(),
  ])
  expect(Math.abs(name!.y - buttons!.y)).toBeLessThan(20)
})

test('several runs have their own row when they do not fit', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 560, height: 390 })
  await openCharts(mount, page, { runs: 3, model: LONG_MODEL })
  await expect(runLine(page)).toBeVisible()
  await expect.poll(() => getFaults(page)).toEqual([])
})

test.describe('the title and the legend', () => {
  /** The top of the first entry, from the top of the title */
  const getOffset = (page: Page) =>
    page.evaluate(() => {
      const legend = document.querySelector('.chart-legend')!
      const title = legend.querySelector('.chart-legend-title')!
      const entry = [...legend.querySelectorAll('button, li')].find(
        (element) => element.getBoundingClientRect().width > 1,
      )!
      const middle = (element: Element) => {
        const { top, height } = element.getBoundingClientRect()
        return top + height / 2
      }
      return middle(entry) - middle(title)
    })

  test('share a row', async ({ mount, page }) => {
    await page.setViewportSize({ width: 1280, height: 480 })
    await openCharts(mount, page)
    await expect
      .poll(async () => Math.abs(await getOffset(page)))
      .toBeLessThan(6)
  })
  test('have two rows when both do not fit', async ({ mount, page }) => {
    await page.setViewportSize({ width: 683, height: 325 })
    await openCharts(mount, page, {
      quantity:
        'Discharge of the made-up upper basin with all of its tributaries and more',
    })
    await expect.poll(() => getOffset(page)).toBeGreaterThan(10)
  })
})

test.describe('a chart follows the height of the window', () => {
  /** How much of the view the chart takes, and whether its plot fits in it */
  const getFit = (page: Page, index = 0) =>
    page
      .locator('.chart-v5')
      .nth(index)
      .evaluate((chart) => {
        // A plot out of view is not drawn again before it is in view
        chart.scrollIntoView()
        const view = chart.parentElement!.clientHeight
        const svg = chart.querySelector('.chart-container svg')!
        return {
          chart: Math.round(chart.getBoundingClientRect().height - view),
          svg: svg.getBoundingClientRect().height < view,
        }
      })

  for (const charts of [1, 3]) {
    test(`lower and higher with ${charts} charts`, async ({ mount, page }) => {
      await page.setViewportSize({ width: 1280, height: 1000 })
      await openCharts(mount, page, { charts })
      const high = await heightOf(page, plot)
      for (const height of [420, 480, 340]) {
        await page.setViewportSize({ width: 1280, height })
        await expect.poll(() => getFit(page)).toEqual({ chart: 0, svg: true })
        await expect
          .poll(() => getFit(page, charts - 1))
          .toEqual({ chart: 0, svg: true })
      }
      await page.setViewportSize({ width: 1280, height: 1000 })
      await expect
        .poll(async () => Math.abs((await heightOf(page, plot)) - high))
        .toBeLessThan(2)
    })
  }
})

const scrollTop = (page: Page) =>
  chartsScroller(page).evaluate((element) => element.scrollTop)
const snapType = (page: Page) =>
  chartsScroller(page).evaluate(
    (element) => getComputedStyle(element).scrollSnapType,
  )

for (const step of [100, 120]) {
  test(`steps of ${step} px of a mouse wheel scroll on`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 480 })
    await openCharts(mount, page)
    await plot(page).hover()
    for (let count = 1; count <= 5; count++) {
      await page.mouse.wheel(0, step)
      await expect.poll(() => scrollTop(page)).toBe(count * step)
      // Longer than the browser takes to go to a stop
      await page.waitForTimeout(300)
      expect(await scrollTop(page)).toBe(count * step)
    }
    expect(await snapType(page)).toBe('none')
  })
}

test.describe('the stops for a finger', () => {
  test.use({ ...phone, isMobile: true })

  /** Up, with events of touch: not every platform has them in a made-up scroll */
  async function swipe(page: Page, distance: number) {
    const session = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove', y: number) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: [{ x: 400, y }],
      })
    const start = 350
    await touch('touchStart', start)
    for (let step = 1; step <= 10; step++) {
      await touch('touchMove', start - (distance * step) / 10)
    }
    // Held still, or it would go on by itself
    await page.waitForTimeout(200)
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
  }

  test('hold a chart that is nearly in place', async ({ mount, page }) => {
    await openCharts(mount, page)
    // The browser would choose one of the charts to start with
    expect(await scrollTop(page)).toBe(0)
    const next = await page
      .locator('.chart-v5')
      .nth(1)
      .evaluate(
        (chart) =>
          chart.getBoundingClientRect().top -
          chart.parentElement!.getBoundingClientRect().top,
      )
    await swipe(page, next - 40)
    await expect.poll(() => snapType(page)).toMatch(/^y/)
    await expect
      .poll(async () => Math.abs((await scrollTop(page)) - next))
      .toBeLessThan(2)
  })

  test('are not there with less motion', async ({ mount, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openCharts(mount, page)
    await swipe(page, 150)
    await expect.poll(() => scrollTop(page)).toBeGreaterThan(50)
    expect(await snapType(page)).toBe('none')
  })
})

test.describe('with the focus in a field', () => {
  async function openSearch(mount: Mount, page: Page) {
    await openCharts(mount, page)
    await page.locator('.app-bar-search').click()
    await expect(page.getByRole('dialog').locator('input')).toBeFocused()
  }
  const layout = (page: Page) => page.locator('.weboc-layout')

  test.describe('on a tablet', () => {
    test.use({
      viewport: { width: 1024, height: 768 },
      hasTouch: true,
      isMobile: true,
    })

    test('the keyboard changes nothing', async ({ mount, page }) => {
      await openSearch(mount, page)
      await page.setViewportSize({ width: 1024, height: 400 })
      await expect.poll(() => page.evaluate(() => window.innerHeight)).toBe(400)
      await expect(page.locator('.app-bar-search')).toHaveCount(1)
      await expect(layout(page)).not.toHaveAttribute('data-low')
    })

    test('turning it does', async ({ mount, page }) => {
      await openSearch(mount, page)
      await page.setViewportSize({ width: 900, height: 390 })
      await expect(layout(page)).toHaveAttribute('data-low')
    })
  })

  test('a window with a mouse gets low', async ({ mount, page }) => {
    await page.setViewportSize({ width: 1024, height: 768 })
    await openSearch(mount, page)
    await page.setViewportSize({ width: 1024, height: 400 })
    await expect(layout(page)).toHaveAttribute('data-low')
  })
})

test.describe('another height of the window', () => {
  const low = { width: 1280, height: 480 }
  const high = { width: 1280, height: 800 }

  for (const [name, from, to] of [
    ['lower', high, low],
    ['higher', low, high],
  ] as const) {
    test(`keeps the focus in the run line when it gets ${name}`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize(from)
      await openCharts(mount, page)
      await expect.poll(() => isOneRow(page)).toBe(from === low)
      const button = page.getByTestId('run-line-previous')
      await button.focus()
      await page.setViewportSize(to)
      await expect.poll(() => isOneRow(page)).toBe(to === low)
      await expect(button).toBeFocused()
    })

    test(`keeps the list of runs open when it gets ${name}`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize(from)
      await openCharts(mount, page, { runs: 4 })
      await expect.poll(() => isOneRow(page)).toBe(from === low)
      const more = page.getByTestId('run-line-more')
      await more.click()
      await expect(more).toHaveAttribute('aria-expanded', 'true')
      const list = page.locator('[data-name="ui-popover"]:visible')
      await expect(list).toBeVisible()
      await page.setViewportSize(to)
      await expect.poll(() => isOneRow(page)).toBe(to === low)
      await expect(more).toHaveAttribute('aria-expanded', 'true')
      await expect(list).toBeVisible()
      // Still below its button
      await expect
        .poll(async () => {
          const [a, b] = [await more.boundingBox(), await list.boundingBox()]
          return Math.abs(b!.y - a!.y - a!.height)
        })
        .toBeLessThan(16)
    })
  }

  for (const [name, size] of [
    ['one row', low],
    ['two rows', { width: 480, height: 480 }],
  ] as const) {
    test(`tab goes along ${name} as on the screen`, async ({ mount, page }) => {
      await page.setViewportSize(size)
      await openCharts(mount, page, { runs: 4, model: LONG_MODEL })
      await expect.poll(() => isOneRow(page)).toBe(size === low)
      const order = await page.evaluate(() => {
        const bar = document.querySelector(
          '[data-name="ui-toolbar"].weboc-pane-header',
        )!
        const line = document.querySelector('[data-testid="run-line"]')!
        return [...document.querySelectorAll<HTMLElement>('button')]
          .filter(
            (button) =>
              (bar.contains(button) || line.contains(button)) &&
              button.checkVisibility({ visibilityProperty: true }),
          )
          .map((button) => {
            const { left, top } = button.getBoundingClientRect()
            return { left, top }
          })
      })
      expect(order.length).toBeGreaterThan(4)
      order.slice(1).forEach(({ left, top }, index) => {
        const before = order[index]
        const isSameRow = Math.abs(top - before.top) < 15
        expect(isSameRow ? left > before.left : top > before.top).toBe(true)
      })
    })
  }

  test('an open dialog of the toolbar takes no room in it', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await openCharts(mount, page)
    await expect.poll(() => isOneRow(page)).toBe(true)
    await page.getByRole('button', { name: 'Download time series' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.waitForTimeout(500)
    expect(await isOneRow(page)).toBe(true)
  })

  test('keeps the focus and the list in a browser without moveBefore', async ({
    mount,
    page,
  }) => {
    await page.addInitScript(() => {
      delete (Element.prototype as { moveBefore?: unknown }).moveBefore
    })
    await page.setViewportSize(high)
    await openCharts(mount, page, { runs: 4 })
    const more = page.getByTestId('run-line-more')
    const button = page.getByTestId('run-line-previous')
    await button.focus()
    await page.setViewportSize(low)
    await expect.poll(() => isOneRow(page)).toBe(true)
    await expect(button).toBeFocused()

    await more.click()
    await expect(more).toHaveAttribute('aria-expanded', 'true')
    const list = page.locator('[data-name="ui-popover"]')
    await expect(list).toBeVisible()
    for (const size of [high, low]) {
      await page.setViewportSize(size)
      await expect.poll(() => isOneRow(page)).toBe(size === low)
      await expect(more).toHaveAttribute('aria-expanded', 'true')
      await expect(list).toBeVisible()
      expect(
        await page.evaluate(() => document.activeElement === document.body),
      ).toBe(false)
    }
    // It still closes
    await page.keyboard.press('Escape')
    await expect(list).toBeHidden()
    await expect(more).toHaveAttribute('aria-expanded', 'false')
    await expect(more).toBeFocused()
  })

  test.describe('with a finger', () => {
    test.use({ ...phone, isMobile: true })
    test('the name of the plot has the room that is left', async ({
      mount,
      page,
    }) => {
      await openCharts(mount, page)
      await expect.poll(() => isOneRow(page)).toBe(true)
      await expect
        .poll(() =>
          page
            .locator('.window-bar__title')
            .getByText('Upper basin')
            .evaluate((name) => name.scrollWidth - name.clientWidth),
        )
        .toBeLessThanOrEqual(0)
      expect(await getFaults(page)).toEqual([])
    })
  })
})

test('the bar is low with a style sheet that makes it higher', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openCharts(mount, page)
  await page.evaluate(() => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync('.weboc-app-bar { height: 80px }')
    document.adoptedStyleSheets.push(sheet)
  })
  await expect.poll(() => heightOf(page, header)).toBe(80)
  await page.setViewportSize({ width: 1280, height: 480 })
  await expect.poll(() => heightOf(page, header)).toBe(40)
})

test('charts next to a map have their own two rows', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 480 })
  await openCharts(mount, page, { path: 'split-series' })
  await expect.poll(() => isOneRow(page)).toBe(false)
  await expect.poll(() => getFaults(page)).toEqual([])
  await expect.poll(() => heightOf(page, plot)).toBeGreaterThan(270)
})

for (const [width, height] of [
  [1280, 500],
  [390, 844],
]) {
  test(`nothing changes at ${width}x${height}`, async ({ mount, page }) => {
    await page.setViewportSize({ width, height })
    await openCharts(mount, page)
    await expect(page.locator('.weboc-layout')).not.toHaveAttribute('data-low')
    expect(await isOneRow(page)).toBe(false)
    await expect(toolbar(page)).not.toHaveClass(/window-bar--low/)
  })
}

test.describe('the map', () => {
  const story = 'spatialdisplay/SpatialDisplay/WithRun'
  const legend = (page: Page) => page.locator('.map-legend__plate')
  const slider = (page: Page) => page.locator('.spatial-display__slider')
  const boxes = async (page: Page) => {
    const [a, b] = [
      (await legend(page).boundingBox())!,
      (await slider(page).boundingBox())!,
    ]
    return { legend: a, slider: b }
  }
  /** The height that the two take from the bottom of the map */
  const getCovered = async (page: Page) => {
    const box = await boxes(page)
    const map = (await page.getByTestId('map-host').boundingBox())!
    return map.y + map.height - Math.min(box.legend.y, box.slider.y)
  }
  const isBeside = async (page: Page) => {
    const box = await boxes(page)
    return box.legend.x + box.legend.width <= box.slider.x
  }

  for (const [width, height] of [
    [844, 390],
    [683, 325],
    [1280, 480],
  ]) {
    test(`has its legend beside the slider at ${width}x${height}`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await mount(story, { width, height: height - 40, levels: 3 })
      await expect.poll(() => isBeside(page)).toBe(true)
      await expect.poll(() => getCovered(page)).toBeLessThan(110)
      // The key of the icons is one line, with every level in it
      await expect(page.locator('.threshold-key')).toBeVisible()
      expect(
        await heightOf(page, (p) => p.locator('.threshold-key')),
      ).toBeLessThan(40)
      // The slider or the legend says how old the data is
      await expect(
        page
          .locator(
            '[data-testid="data-info"]:visible, .map-legend__age:visible',
          )
          .first(),
      ).toContainText(/T0 .+ d/)
    })
  }

  for (const [width, height] of [
    [844, 390],
    [683, 325],
    [1280, 480],
    [500, 390],
  ]) {
    test(`says the name of each level at ${width}x${height}`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await mount(story, { width, height: height - 40, levels: 3 })
      const key = page.locator('.threshold-key')
      // The highest first, each with its icon, name and number
      await expect(key.locator('.threshold-key__entry')).toHaveText([
        /^Extreme\s*1$/,
        /^Warning\s*1$/,
        /^Watch\s*1$/,
      ])
      await expect(key.locator('img')).toHaveCount(3)
    })
  }

  test.describe('with long names of the levels', () => {
    const entries = (page: Page) =>
      page.locator('.threshold-key .threshold-key__entry')
    const isAnyCut = (page: Page) =>
      page
        .locator('.threshold-key .threshold-key__name')
        .evaluateAll((names) =>
          names.some((name) => name.scrollWidth > name.clientWidth + 1),
        )

    test('are whole when there is room', async ({ mount, page }) => {
      await page.setViewportSize({ width: 1280, height: 480 })
      await mount(story, {
        width: 1280,
        height: 440,
        levels: 5,
        longLevels: true,
      })
      await expect(entries(page)).toHaveCount(5)
      expect(await isAnyCut(page)).toBe(false)
    })

    test('take two rows before the rest is a number', async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: 844, height: 390 })
      await mount(story, {
        width: 844,
        height: 346,
        levels: 5,
        longLevels: true,
        density: 'touch',
      })
      await expect(entries(page)).toHaveCount(4)
      await expect(page.locator('.threshold-key__more')).toHaveText('+1')
      const tops = await entries(page).evaluateAll((all) =>
        all.map((entry) => Math.round(entry.getBoundingClientRect().top)),
      )
      expect(tops[0]).toBe(tops[1])
      expect(tops[2]).toBe(tops[3])
      expect(tops[2]).toBeGreaterThan(tops[0])
    })
  })

  test('has the highest level whole when not all of them fit', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 330, height: 390 })
    await page.addInitScript(() => {
      document.documentElement.style.fontSize = '200%'
    })
    await mount(story, { width: 330, height: 350, levels: 3 })
    const key = page.locator('.threshold-key')
    const first = key.locator('.threshold-key__entry').first()
    await expect(first).toHaveText(/^Extreme\s*1$/)
    await expect(key.locator('button[aria-expanded="false"]')).toHaveText(
      /^\+\d/,
    )
    expect(
      await first
        .locator('.threshold-key__name')
        .evaluate((name) => name.scrollWidth - name.clientWidth),
    ).toBeLessThanOrEqual(0)
    // What is shown fits in the plate
    const [a, b] = [await legend(page).boundingBox(), await key.boundingBox()]
    expect(b!.x + b!.width).toBeLessThanOrEqual(a!.x + a!.width + 1)
  })

  test('has them above each other with text of 200%', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await mount(story, { width: 844, height: 350, levels: 3 })
    await expect.poll(() => isBeside(page)).toBe(true)
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    await expect.poll(() => isBeside(page)).toBe(false)
    await expect
      .poll(async () => {
        const box = await boxes(page)
        return box.legend.y + box.legend.height <= box.slider.y
      })
      .toBe(true)
  })

  test('unfolds the key when asked to', async ({ mount, page }) => {
    await page.setViewportSize({ width: 1280, height: 480 })
    await mount(story, { width: 1280, height: 440, levels: 3 })
    const key = page.locator('.threshold-key')
    await key.locator('button[aria-expanded="false"]').click()
    await expect(key.locator('button[aria-expanded="true"]')).toBeVisible()
    expect(await isBeside(page)).toBe(true)
  })

  test('is as before in a window of 500 px', async ({ mount, page }) => {
    await page.setViewportSize({ width: 1280, height: 500 })
    await mount(story, { width: 1280, height: 440, levels: 3 })
    await expect(legend(page)).toBeVisible()
    await expect(slider(page)).toBeVisible()
    expect(await isBeside(page)).toBe(false)
  })
})
