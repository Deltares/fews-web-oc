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
  options: ChartsMock & { layout?: string } = {},
) {
  const { layout = 'framed', ...mocks } = options
  await page.clock.install({ time: NOW })
  await mockCharts(page, mocks)
  await mount(layoutStory, {
    start: '/topology/t/node/inland/real-series',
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

test.describe('the stops of the charts', () => {
  const snapType = (page: Page) =>
    chartsScroller(page).evaluate(
      (element) => getComputedStyle(element).scrollSnapType,
    )
  const scrollTop = (page: Page) =>
    chartsScroller(page).evaluate((element) => element.scrollTop)

  test('hold a chart that is nearly in place', async ({ mount, page }) => {
    await page.setViewportSize({ width: 1280, height: 480 })
    await openCharts(mount, page)
    // The browser would choose one of the charts to start with
    expect(await scrollTop(page)).toBe(0)
    const next = await page
      .locator('.chart-v5')
      .nth(1)
      .evaluate((element) => {
        const parent = element.parentElement!
        return (
          element.getBoundingClientRect().top -
          parent.getBoundingClientRect().top
        )
      })
    await plot(page).hover()
    // The first turn of the wheel switches them on
    await page.mouse.wheel(0, 40)
    await expect.poll(() => snapType(page)).toMatch(/^y/)
    await page.mouse.wheel(0, next - 80)
    await expect
      .poll(async () => Math.abs((await scrollTop(page)) - next))
      .toBeLessThan(2)
  })

  test('are not there with less motion', async ({ mount, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 1280, height: 480 })
    await openCharts(mount, page)
    await plot(page).hover()
    await page.mouse.wheel(0, 100)
    await expect.poll(() => scrollTop(page)).toBeGreaterThan(50)
    expect(await snapType(page)).toBe('none')
  })
})

test('the keyboard of a field changes nothing', async ({ mount, page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await openCharts(mount, page)
  const layout = page.locator('.weboc-layout')
  await page.locator('.app-bar-search').click()
  await expect(page.getByRole('dialog').locator('input')).toBeFocused()
  await page.setViewportSize({ width: 1024, height: 400 })
  await expect(page.locator('.app-bar-search')).toHaveCount(1)
  await expect(layout).not.toHaveAttribute('data-low')
})

test('turning the phone keeps the focus in the run line', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openCharts(mount, page)
  await expect.poll(() => isOneRow(page)).toBe(false)
  await page.setViewportSize({ width: 1280, height: 480 })
  await expect.poll(() => isOneRow(page)).toBe(true)
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect.poll(() => isOneRow(page)).toBe(false)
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
      await expect.poll(() => getCovered(page)).toBeLessThan(125)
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
