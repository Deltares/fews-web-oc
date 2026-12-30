import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'
import { mockDashboardWebService } from './dashboardMocks'

/** The toolbar of a dashboard panel: one row, with a menu for the rest */
const story = 'dashboard/DashboardDisplay/Panels'
const names = {
  chart: 'River overview · Charts',
  dynamicReport: 'River overview · Dynamic report',
  report: 'Bulletin',
  map: 'Coast',
}
/** Its buttons are larger, so fewer fit */
const touch = { density: 'touch' }
type PanelName = keyof typeof names

/** On a desktop: the first column has the width, whatever the window is */
const narrowColumn = (width: number) => `
.dashboard-container {
  grid-template-columns: ${width}px 1fr;
  grid-template-rows: repeat(4, 400px);
  grid-template-areas: 'a .' 'b .' 'c .' 'd .';
  overflow: auto;
}`

async function mountPanels(
  mount: (story: string, props?: object) => Promise<Locator>,
  page: Page,
  width: number,
  options: Parameters<typeof mockDashboardWebService>[1] = {},
  props: object = {},
) {
  await page.setViewportSize({ width: 1000, height: 1750 })
  await mockDashboardWebService(page, {
    charts: { charts: 1 },
    ...options,
    css: narrowColumn(width),
  })
  const component = await mount(story, {
    width: 900,
    height: 1700,
    map: true,
    ...props,
  })
  const panel = (name: PanelName) =>
    component.getByRole('region', { name: names[name], exact: true })
  const row = (name: PanelName) => panel(name).locator('[data-panel-row]')
  const more = (name: PanelName) =>
    component.getByRole('button', { name: `More for ${names[name]}` })
  // A style element of the test is not allowed by the page
  const setWidth = (next: number) =>
    page.evaluate((css) => {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(css)
      document.adoptedStyleSheets = [sheet]
    }, `.dashboard-container { grid-template-columns: ${next}px 1fr !important }`)
  await expect(panel('map').locator('canvas')).toBeVisible()
  await expect(panel('chart').locator('.chart-v5')).toHaveCount(1)
  return { component, panel, row, more, setWidth }
}

/** What is wrong with a row, and what of it is in the menu */
const readRow = (row: Locator) =>
  row.evaluate((element) => {
    const faults: string[] = []
    const outer = element.getBoundingClientRect()
    const shown = [
      ...element.querySelectorAll<HTMLElement>(
        'h2:not(.tw\\:sr-only), button, [role="combobox"], .dashboard-panel-time',
      ),
    ]
      .filter((control) => !control.closest('[popover]'))
      .filter((control) =>
        control.checkVisibility({ visibilityProperty: true }),
      )
    const boxes = shown.map((control) => ({
      name: control.getAttribute('aria-label') ?? control.textContent?.trim(),
      box: control.getBoundingClientRect(),
    }))
    const middles = boxes.map(({ box }) => box.top + box.height / 2)
    if (Math.max(...middles) - Math.min(...middles) > 6) {
      faults.push('more than one row')
    }
    boxes.sort((a, b) => a.box.left - b.box.left)
    for (const [index, { name, box }] of boxes.entries()) {
      if (box.left < outer.left - 1 || box.right > outer.right + 1) {
        faults.push(`${name} is outside the panel`)
      }
      const former = boxes[index - 1]
      if (former && former.box.right > box.left + 1) {
        faults.push(`${name} covers ${former.name}`)
      }
    }
    const heading = element.querySelector('h2')
    if (heading && heading.getBoundingClientRect().width < 24) {
      if (!heading.classList.contains('tw:sr-only')) faults.push('no name')
    }
    const hidden = element.querySelectorAll(
      '.panel-row-part[data-row-place="menu"]',
    )
    const menu = element.querySelector<HTMLElement>('.panel-row-menu')!
    return {
      faults,
      height: outer.height,
      hidden: hidden.length,
      hasMenu: menu.checkVisibility({ visibilityProperty: true }),
    }
  })

test.describe('the toolbar of a panel on a desktop', () => {
  for (const name of Object.keys(names) as PanelName[]) {
    test(`is one row at any width: ${names[name]}`, async ({ mount, page }) => {
      const { row, setWidth } = await mountPanels(mount, page, 200)
      const hidden: number[] = []
      // A wider map has its controls over the map, or in the toolbar as before
      const wide = name === 'map' ? [] : [560, 700]
      for (const width of [200, 240, 280, 320, 360, 400, 440, 470, ...wide]) {
        await setWidth(width)
        await expect(async () => {
          const state = await readRow(row(name))
          expect(state.faults, `${width} px`).toEqual([])
          expect(state.height).toBeLessThanOrEqual(48)
          // The menu is there for something, and only then
          expect(state.hasMenu).toBe(state.hidden > 0)
          hidden.push(state.hidden)
        }).toPass({ timeout: 5000 })
      }
      // The narrowest panel has a menu and the widest needs none
      expect(hidden[0]).toBeGreaterThan(0)
      expect(hidden.at(-1)).toBe(0)
    })
  }

  test('nothing is in the menu that has room', async ({ mount, page }) => {
    const { row, setWidth } = await mountPanels(mount, page, 200)
    for (const name of ['chart', 'report', 'map'] as const) {
      for (const width of [240, 300, 360, 420]) {
        await setWidth(width)
        await page.waitForTimeout(150)
        const wrong = await row(name).evaluate((element) => {
          const right = () =>
            element
              .querySelector('.dashboard-panel-actions')!
              .getBoundingClientRect().right
          const limit = element.getBoundingClientRect().right + 1
          const parts = element.querySelectorAll<HTMLElement>(
            '.panel-row-part[data-row-place="menu"]',
          )
          // Each one put back on its own is too much
          return [...parts]
            .filter((part) => {
              delete part.dataset.rowPlace
              const fits = right() <= limit - 6
              part.dataset.rowPlace = 'menu'
              return fits
            })
            .map((part) => part.textContent)
        })
        expect(wrong, `${name} at ${width} px`).toEqual([])
      }
    }
  })

  test('the full name is in the tooltip and for a screen reader', async ({
    mount,
    page,
  }) => {
    const { panel } = await mountPanels(mount, page, 260)
    const heading = panel('chart').getByRole('heading', {
      name: names.chart,
      exact: true,
    })
    await expect(heading).toHaveAttribute('tabindex', '0')
    await heading.focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    await expect(page.locator('[data-name="ui-tooltip"]:visible')).toHaveText(
      names.chart,
    )
  })
})

test.describe('the menu of a panel', () => {
  test('has the main choice and the plots of a chart, in the order of the row', async ({
    mount,
    page,
  }) => {
    const { panel, more } = await mountPanels(mount, page, 200, {}, touch)
    await more('chart').click()
    const items = page.getByRole('menu').first().getByRole('menuitem')
    await expect(items).toHaveText([
      /^Display\s+Chart$/,
      /^Plot\s+Upper basin$/,
      /^Download/,
      /in full display$/,
    ])
    await expectNoViolations(page)

    // By the keyboard: to the choices, the table and back to the button
    await page.keyboard.press('Home')
    await page.keyboard.press('ArrowRight')
    const table = page.getByRole('menuitemradio', { name: 'Table' })
    await expect(table).toBeVisible()
    await expect(
      page.getByRole('menuitemradio', { name: 'Chart' }),
    ).toHaveAttribute('aria-checked', 'true')
    await table.click()
    await expect(panel('chart').getByRole('table')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(more('chart')).toBeFocused()
  })

  test('opens the layer and the locations of a map, and gets the focus back', async ({
    mount,
    page,
  }) => {
    const { more } = await mountPanels(mount, page, 200)
    await more('map').click()
    await page.getByRole('menuitem', { name: 'Currents' }).click()
    const layer = page.getByRole('dialog', { name: 'Layer information' })
    await expect(layer).toBeVisible()
    await expect(layer).toBeInViewport({ ratio: 0.9 })
    await expect(layer.locator(':focus')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(layer).toBeHidden()
    await expect(more('map')).toBeFocused()
  })

  test('has a search field for a long list', async ({ mount, page }) => {
    const plots = Array.from({ length: 12 }, (_, index) => `Basin ${index + 1}`)
    const { panel, more } = await mountPanels(
      mount,
      page,
      200,
      { reportLocations: 40, charts: { charts: 1, plots } },
      touch,
    )
    await more('dynamicReport').click()
    await page.getByRole('menuitem', { name: /^Location\s+Station 1$/ }).click()
    const search = page.getByRole('combobox', { name: 'Filter options' })
    await expect(search).toBeFocused()
    await expect(page.getByRole('menu')).toHaveCount(0)
    const options = page.getByRole('option')
    await expect(options.first()).toBeInViewport({ ratio: 0.9 })
    await expectNoViolations(page)
    // By its name and by its id
    await search.fill('station 33')
    await expect(options).toHaveText(['Station 33'])
    await search.fill('gauge-27')
    await expect(options).toHaveText(['Station 27'])
    await options.click()
    await expect(search).toHaveCount(0)
    await expect(more('dynamicReport')).toBeFocused()
    await more('dynamicReport').click()
    await expect(
      page.getByRole('menuitem', { name: /^Location\s+Station 27$/ }),
    ).toBeVisible()
    await page.keyboard.press('Escape')

    // Closed without a choice
    await more('chart').click()
    await page.getByRole('menuitem', { name: /^Plot\s+Basin 1$/ }).click()
    await expect(search).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(search).toHaveCount(0)
    await expect(more('chart')).toBeFocused()
    await more('chart').click()
    await page.getByRole('menuitem', { name: /^Plot/ }).click()
    await search.fill('basin 11')
    await page.keyboard.press('Enter')
    await more('chart').click()
    await expect(
      page.getByRole('menuitem', { name: /^Plot\s+Basin 11$/ }),
    ).toBeVisible()
    await expect(panel('chart')).toBeVisible()
  })

  test('a search field that is gone does not open again by itself', async ({
    mount,
    page,
  }) => {
    const { more, setWidth } = await mountPanels(
      mount,
      page,
      200,
      { reportLocations: 40 },
      touch,
    )
    const location = page.getByRole('menuitem', { name: /^Location/ })
    const search = page.getByRole('combobox', { name: 'Filter options' })
    await more('dynamicReport').click()
    await location.click()
    await expect(search).toBeFocused()
    // With more room the list is in the row
    await setWidth(560)
    await expect(search).toHaveCount(0)
    await setWidth(200)
    await expect(more('dynamicReport')).toBeVisible()
    await page.waitForTimeout(300)
    await expect(search).toHaveCount(0)
    // It opens when it is asked for
    await more('dynamicReport').click()
    await location.click()
    await expect(search).toBeFocused()
  })

  test('opens the dialog of the download', async ({ mount, page }) => {
    const { more } = await mountPanels(mount, page, 200, {}, touch)
    await more('chart').click()
    await page.getByRole('menuitem', { name: /^Download/ }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.locator(':focus')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(more('chart')).toBeFocused()
  })

  test('says the time of a map in full', async ({ mount, page }) => {
    const { more } = await mountPanels(mount, page, 200, {}, touch)
    await more('map').click()
    await expect(
      page.getByRole('menu').getByRole('group', {
        name: /^valid 25 Dec 2026, \d{2}:00 \S+$/,
      }),
    ).toBeVisible()
  })
})

test('the focus goes along into the menu and back', async ({ mount, page }) => {
  const { panel, more, setWidth } = await mountPanels(mount, page, 700)
  const choice = panel('chart').getByRole('radio', { name: 'Chart' })
  await choice.focus()
  await setWidth(200)
  await expect(more('chart')).toBeFocused()
  await setWidth(700)
  await expect(more('chart')).toBeHidden()
  await expect(choice).toBeFocused()

  // A button that stays keeps it
  const enlarge = panel('chart').getByTestId('dashboard-panel-enlarge')
  await enlarge.focus()
  await setWidth(200)
  await expect(more('chart')).toBeVisible()
  await expect(enlarge).toBeFocused()
})

test('a map that gets wide has no menu any more', async ({ mount, page }) => {
  const { more, panel, setWidth } = await mountPanels(
    mount,
    page,
    200,
    {},
    { width: 1300 },
  )
  await page.setViewportSize({ width: 1400, height: 1750 })
  await expect(more('map')).toBeVisible()
  await more('map').focus()
  await setWidth(1200)
  await expect(more('map')).toBeHidden()
  await expect(panel('map').locator('[data-panel-row]')).toHaveCount(0)
  await expect(
    panel('map').getByTestId('dashboard-panel-enlarge'),
  ).toBeFocused()
  await setWidth(600)
  await setWidth(200)
  await expect(more('map')).toBeVisible()
  await more('map').click()
  await expect(page.getByRole('menuitem')).not.toHaveCount(0)
  await page.keyboard.press('Escape')
  await setWidth(1200)
  await expect(more('map')).toBeHidden()
})

for (const layout of ['classic', 'framed']) {
  test(`a map keeps the focus when it is enlarged, in the ${layout} layout`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1000, height: 800 })
    await mockDashboardWebService(page)
    const component = await mount(story, {
      width: 900,
      height: 700,
      map: true,
      layout,
    })
    const enlarge = component.getByRole('button', { name: 'Enlarge Coast' })
    const restore = component.getByRole('button', { name: 'Restore Coast' })
    await expect(component.locator('[data-panel-row]')).toHaveCount(4)
    for (let round = 0; round < 2; round++) {
      await enlarge.focus()
      await page.keyboard.press('Enter')
      await expect(restore).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(enlarge).toBeFocused()
    }
  })
}

for (const width of [200, 300, 382]) {
  test(`the depths do not cover the legend in a map of ${width} px`, async ({
    mount,
    page,
  }) => {
    const { panel } = await mountPanels(mount, page, width, { depths: true })
    const map = panel('map')
    const legend = map.locator('.map-legend__plate')
    const slider = map.locator('.elevation-slider')
    await expect(legend).toBeVisible()
    await expect(slider).toBeVisible()
    await expect(async () => {
      const a = (await legend.boundingBox())!
      const b = (await slider.boundingBox())!
      const isApart =
        a.x + a.width <= b.x + 1 ||
        b.x + b.width <= a.x + 1 ||
        a.y + a.height <= b.y + 1 ||
        b.y + b.height <= a.y + 1
      expect(isApart, JSON.stringify({ a, b })).toBe(true)
    }).toPass({ timeout: 5000 })
  })
}
