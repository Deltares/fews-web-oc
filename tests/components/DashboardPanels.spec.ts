import { test, expect, type Locator } from '@playwright/test'
import { expectNoViolations } from './axe'
import { mockDashboardWebService } from './dashboardMocks'

const toolbarStory = 'dashboard/DashboardPanelToolbar/Toolbar'
const dashboardStory = 'dashboard/DashboardDisplay/Panels'
const longName = 'Forecast report of the northern catchments and the delta'

async function box(locator: Locator) {
  const result = await locator.boundingBox()
  if (!result) throw new Error('The element has no box')
  return result
}

test.describe('the toolbar of a dashboard panel', () => {
  test('names the panel with a heading at the start of the toolbar', async ({
    mount,
  }) => {
    const component = await mount(toolbarStory)
    const heading = component.getByRole('heading', {
      level: 2,
      name: 'Forecast report',
    })
    await expect(heading).toBeVisible()
    const edit = await box(component.getByRole('button', { name: 'Edit' }))
    const name = await box(heading)
    expect(name.x + name.width).toBeLessThanOrEqual(edit.x)
  })

  test('takes no extra row or height', async ({ mount }) => {
    const component = await mount(toolbarStory)
    const inPanel = await box(component.locator('[data-name="ui-toolbar"]'))
    await component.unmount()
    const outside = await mount(
      'dashboard/DashboardPanelToolbar/OutsideDashboard',
    )
    const plain = await box(outside.getByTestId('toolbar'))
    expect(inPanel.height).toBe(plain.height)
  })

  test('renders nothing outside a dashboard', async ({ mount }) => {
    const component = await mount(
      'dashboard/DashboardPanelToolbar/OutsideDashboard',
    )
    await expect(component.getByRole('button', { name: 'Edit' })).toBeVisible()
    await expect(component.getByRole('heading')).toHaveCount(0)
    await expect(component.getByTestId('dashboard-panel-time')).toHaveCount(0)
    await expect(component.getByTestId('dashboard-panel-enlarge')).toHaveCount(
      0,
    )
  })

  test('shortens the name first, and shows it in full on hover and focus', async ({
    mount,
    page,
  }) => {
    const component = await mount(toolbarStory, { width: 380, name: longName })
    const heading = component.getByRole('heading', { name: longName })
    await expect(heading).toBeVisible()
    const cut = await heading.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    )
    expect(cut).toBe(true)
    // One way to read it in full, not a second one from the browser
    await expect(heading).not.toHaveAttribute('title')
    const tooltip = page.locator('[data-name="ui-tooltip"]:visible')
    await heading.hover()
    await expect(tooltip).toHaveText(longName)
    await page.mouse.move(0, 0)
    await expect(tooltip).toHaveCount(0)
    // With the keyboard
    await heading.focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    await expect(heading).toBeFocused()
    await expect(tooltip).toHaveText(longName)
    // The time is not cut off
    const time = component.getByTestId('dashboard-panel-time')
    const timeCut = await time.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    )
    expect(timeCut).toBe(false)
  })

  test('a name that fits is not a tab stop', async ({ mount }) => {
    const component = await mount(toolbarStory, { width: 840 })
    const heading = component.getByRole('heading', { name: 'Forecast report' })
    await expect(heading).not.toHaveAttribute('tabindex')
  })

  test('shows the valid time with its date and zone, and short when narrow', async ({
    mount,
  }) => {
    const component = await mount(toolbarStory, { width: 840 })
    const time = component.getByTestId('dashboard-panel-time')
    const full = await time.locator('.tw\\:sr-only').textContent()
    expect(full).toMatch(/^valid .*2026.*\d{2}:\d{2} \S+$/)
    await expect(time.locator('[aria-hidden]')).toHaveText(full!)

    await component.update({ width: 380 })
    const narrow = component
    const short = narrow
      .getByTestId('dashboard-panel-time')
      .locator('[aria-hidden]')
    await expect(short).toHaveText(/^\d{2}:\d{2} \S+$/)
    // In full for assistive technology and on hover
    await expect(narrow.getByTestId('dashboard-panel-time')).toHaveAttribute(
      'title',
      full!,
    )
    await expect(
      narrow.getByTestId('dashboard-panel-time').locator('.tw\\:sr-only'),
    ).toHaveText(full!)
  })

  test('shows no time when it is not known', async ({ mount }) => {
    const component = await mount(toolbarStory, { validTime: null })
    await expect(component.getByRole('heading')).toBeVisible()
    await expect(component.getByTestId('dashboard-panel-time')).toHaveCount(0)
  })

  test('does not repeat a name the toolbar already shows', async ({
    mount,
  }) => {
    const component = await mount(toolbarStory, {
      name: 'Currents',
      shownName: 'currents ',
    })
    // Still the heading that names the panel
    const heading = component.getByRole('heading', { name: 'Currents' })
    await expect(heading).toHaveCount(1)
    await expect(heading).toHaveClass(/sr-only/)

    await component.update({ name: 'Currents', shownName: 'Wave height' })
    await expect(heading).not.toHaveClass(/sr-only/)
  })

  test('the enlarge button says what it does and keeps the focus', async ({
    mount,
    page,
  }) => {
    const component = await mount(toolbarStory)
    const button = component.getByTestId('dashboard-panel-enlarge')
    await expect(button).toHaveAccessibleName('Enlarge Forecast report')
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(button).toHaveAccessibleName('Restore Forecast report')
    await expect(button).toBeFocused()
    await page.keyboard.press('Space')
    await expect(button).toHaveAccessibleName('Enlarge Forecast report')
    await expect(button).toBeFocused()
  })

  for (const theme of ['light', 'dark']) {
    for (const density of ['compact', 'touch']) {
      test(`has no accessibility violations, ${theme} ${density}`, async ({
        mount,
        page,
      }) => {
        const component = await mount(toolbarStory, {
          theme,
          density,
          width: 380,
          name: longName,
        })
        await expect(component.getByRole('heading')).toBeVisible()
        await expectNoViolations(page)
      })
    }
  }
})

const panelNames = {
  chart: 'River overview · Charts',
  dynamicReport: 'River overview · Dynamic report',
  report: 'Bulletin',
  embedded: 'Webcam at the weir',
  schematic: 'Pumping station',
  systemMonitor: 'Data feeds',
}

test.describe('the panels of a dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await mockDashboardWebService(page)
  })

  async function mountDashboard(
    mount: (story: string, props?: object) => Promise<Locator>,
    props: object = {},
  ) {
    const { reportPanelName = panelNames.report, ...storyProps } = props as {
      reportPanelName?: string
    }
    const component = await mount(dashboardStory, storyProps)
    const panel = (name: string) =>
      component.getByRole('region', { name, exact: true })
    const enlarge = (name: string) =>
      component.getByRole('button', { name: `Enlarge ${name}`, exact: true })
    const restore = (name: string) =>
      component.getByRole('button', { name: `Restore ${name}`, exact: true })
    await expect(enlarge(panelNames.chart)).toBeVisible()
    await expect(enlarge(panelNames.dynamicReport)).toBeVisible()
    await expect(enlarge(reportPanelName)).toBeVisible()
    return { component, panel, enlarge, restore }
  }

  test('every panel is a region with a name of its own', async ({ mount }) => {
    const { component, panel } = await mountDashboard(mount)
    // A report has a region of its own inside its panel
    const panels = component.locator('[data-testid="dashboard-panel"]')
    await expect(panels).toHaveCount(4)
    for (const region of await panels.all()) {
      await expect(region).toHaveRole('region')
    }
    // Two panels show the same node: they also say what they show of it
    for (const name of [panelNames.chart, panelNames.dynamicReport]) {
      await expect(
        panel(name).getByRole('heading', { level: 2, name, exact: true }),
      ).toBeVisible()
    }
    await expect(
      panel(panelNames.report).getByRole('heading', {
        name: panelNames.report,
      }),
    ).toBeVisible()
  })

  test('different nodes with the same name get names of their own', async ({
    mount,
  }) => {
    // The report node has the name of the node of the chart and its report
    const { component, panel, enlarge } = await mountDashboard(mount, {
      reportNodeName: 'River overview',
      reportPanelName: 'River overview · Reports',
    })
    await expect(panel('River overview · Reports')).toBeVisible()
    await expect(enlarge('River overview · Reports')).toHaveCount(1)
    await expect(enlarge(panelNames.chart)).toHaveCount(1)
    await component.unmount()

    // Two reports of nodes with the same name: the parent tells them apart
    const twins = await mountDashboard(mount, {
      twinReports: true,
      reportPanelName: 'North · Bulletin · Reports',
    })
    await expect(twins.enlarge('North · Bulletin · Reports')).toHaveCount(1)
    await expect(twins.enlarge('South · Bulletin · Reports')).toHaveCount(1)
    const names = await twins.component
      .locator('[data-testid="dashboard-panel"]')
      .evaluateAll((regions) =>
        regions.map(
          (region) =>
            region.getAttribute('aria-label') ??
            document.getElementById(region.getAttribute('aria-labelledby')!)
              ?.textContent,
        ),
      )
    expect(new Set(names).size).toBe(4)
  })

  test('a panel without a toolbar has its name as label and its button in the corner', async ({
    mount,
  }) => {
    const { component, panel, enlarge, restore } = await mountDashboard(mount)
    const embedded = panel(panelNames.embedded)
    await expect(embedded).toHaveAttribute('aria-label', panelNames.embedded)
    await expect(embedded.getByRole('heading')).toHaveCount(0)

    // Top right, inside the panel, on a surface of its own
    const button = enlarge(panelNames.embedded)
    await expect(button).toBeVisible()
    const region = await box(embedded)
    const corner = await box(embedded.locator('.dashboard-panel-corner'))
    expect(corner.x + corner.width).toBeLessThanOrEqual(region.x + region.width)
    expect(corner.x + corner.width).toBeGreaterThan(region.x + region.width - 8)
    expect(corner.y).toBeGreaterThanOrEqual(region.y)
    expect(corner.y).toBeLessThan(region.y + 8)
    expect(
      await embedded
        .locator('.dashboard-panel-corner')
        .evaluate((element) => getComputedStyle(element).backgroundColor),
    ).not.toMatch(/rgba\(.*, 0\)|transparent/)
    // Smaller than the buttons of a toolbar
    const inToolbar = await box(enlarge(panelNames.report))
    expect((await box(button)).height).toBeLessThan(inToolbar.height)

    await button.focus()
    await component.page().keyboard.press('Enter')
    await expect(restore(panelNames.embedded)).toBeFocused()
    await expect(component.locator('.dashboard-panel--hidden')).toHaveCount(3)
    await restore(panelNames.embedded).click()
    await expect(component.locator('.dashboard-panel--hidden')).toHaveCount(0)
  })

  test('a chart without its toolbar has the button in the bottom corner', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page, { chartsToolbar: false })
    const component = await mount(dashboardStory)
    const chart = component.getByRole('region', {
      name: panelNames.chart,
      exact: true,
    })
    const corner = chart.locator('.dashboard-panel-corner')
    await expect(corner).toBeVisible()
    await expect(chart.getByRole('heading')).toHaveCount(0)
    const region = await box(chart)
    const buttons = await box(corner)
    expect(buttons.y + buttons.height).toBeGreaterThan(
      region.y + region.height - 8,
    )
    expect(buttons.y + buttons.height).toBeLessThanOrEqual(
      region.y + region.height,
    )
    expect(buttons.x + buttons.width).toBeGreaterThan(
      region.x + region.width - 8,
    )
  })

  /** Whether a click in the middle of the element would reach it */
  const isHit = (locator: Locator) =>
    locator.evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      const hit = document.elementFromPoint(x + width / 2, y + height / 2)
      return element.contains(hit)
    })

  for (const width of [1100, 1700]) {
    test(`the buttons of a schematic are in the toolbar of its chart while that is open, ${width} px wide`, async ({
      mount,
      page,
    }) => {
      // Wide, the chart is next to the schematic; else in its place
      await page.setViewportSize({ width: width + 100, height: 720 })
      const { component, panel, enlarge } = await mountDashboard(mount, {
        schematic: true,
        width,
      })
      const schematic = panel(panelNames.schematic)
      const corner = schematic.locator('.dashboard-panel-corner')
      await expect(corner).toBeVisible()

      // What a click on an object of the schematic sends
      await schematic.locator('schematic-status-display').evaluate((element) =>
        element.dispatchEvent(
          new CustomEvent('action', {
            detail: {
              panelId: 'pumps',
              objectId: 'pump-1',
              results: [{ type: 'PI', requests: [] }],
            },
          }),
        ),
      )
      const close = schematic.getByRole('button', {
        name: 'Close time series',
      })
      await expect(close).toBeVisible()
      await expect(corner).toHaveCount(0)
      const button = enlarge(panelNames.schematic)
      await expect(button).toHaveCount(1)
      // In the toolbar of the chart, after its own buttons
      const toolbar = schematic.locator('[data-name="ui-toolbar"]').last()
      await expect(toolbar.getByTestId('dashboard-panel-enlarge')).toBeVisible()
      await expect(
        toolbar.getByTestId('dashboard-panel-full-display'),
      ).toBeVisible()
      const closeBox = await box(close)
      expect((await box(button)).x).toBeGreaterThanOrEqual(
        closeBox.x + closeBox.width,
      )
      // Nothing lies over a button of the toolbar
      for (const control of await toolbar.getByRole('button').all()) {
        expect(await isHit(control)).toBe(true)
      }

      await close.click()
      await expect(close).toHaveCount(0)
      await expect(corner).toBeVisible()
      await expect(
        component.getByTestId('dashboard-panel-enlarge'),
      ).toHaveCount(4)
    })
  }

  // In the narrow dashboard the enlarged panel has no room for both either
  for (const width of [1100, 560]) {
    test(`a schematic that is shown in place of its chart keeps one set of buttons, ${width} px wide`, async ({
      mount,
    }) => {
      const { component, panel } = await mountDashboard(mount, {
        schematic: true,
        width,
      })
      const schematic = panel(panelNames.schematic)
      const corner = schematic.locator('.dashboard-panel-corner')
      const buttons = schematic.getByTestId('dashboard-panel-enlarge')
      /** The buttons of the panel that are there, and can all be clicked */
      const expectOneSet = async () => {
        await expect(buttons).toHaveCount(1)
        await expect(corner).toHaveCount(0)
        const toolbar = schematic.locator('[data-name="ui-toolbar"]', {
          has: component.page().getByTestId('dashboard-panel-enlarge'),
        })
        await expect(toolbar).toHaveCount(1)
        // Once the layout has settled after a change of size
        await expect(async () => {
          for (const control of await toolbar.getByRole('button').all()) {
            // In one column the panel can be below what is in view. While the
            // row changes, a button can go away in between
            await control.scrollIntoViewIfNeeded({ timeout: 1000 })
            expect(await isHit(control)).toBe(true)
          }
        }).toPass()
      }
      await expect(corner).toBeVisible()
      await schematic.locator('schematic-status-display').evaluate((element) =>
        element.dispatchEvent(
          new CustomEvent('action', {
            detail: {
              panelId: 'pumps',
              objectId: 'pump-1',
              results: [{ type: 'PI', requests: [] }],
            },
          }),
        ),
      )
      const close = schematic.getByRole('button', { name: 'Close time series' })
      await expect(close).toBeVisible()
      await expectOneSet()

      // Too narrow for both: the schematic takes the place of the chart
      await schematic
        .getByRole('button', { name: 'Display', exact: true })
        .click()
      const showChart = schematic.getByRole('button', {
        name: 'Time series',
        exact: true,
      })
      await expect(showChart).toBeVisible()
      await expectOneSet()

      await buttons.click()
      await expect(component.locator('.dashboard-panel--hidden')).toHaveCount(3)
      await expect(
        schematic.getByRole('button', {
          name: `Restore ${panelNames.schematic}`,
        }),
      ).toBeVisible()
      await expectOneSet()
      await buttons.click()
      await expect(component.locator('.dashboard-panel--hidden')).toHaveCount(0)
      await expect(showChart).toBeVisible()
      await expectOneSet()

      await showChart.click()
      await expect(close).toBeVisible()
      await expectOneSet()
      await close.click()
      await expect(close).toHaveCount(0)
      await expect(corner).toBeVisible()
      await expect(buttons).toHaveCount(1)
    })
  }

  // The chart of a location takes the place of the map in a narrow panel,
  // and all of the panel when it is maximized
  for (const width of [1100, 1800]) {
    test(`a map with the chart of a location open keeps one set of buttons, ${width} px wide`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: width + 100, height: 720 })
      const { component, panel } = await mountDashboard(mount, {
        map: true,
        mapLocation: true,
        reportPanelName: panelNames.schematic,
        width,
      })
      const map = panel('Coast')
      const corner = map.locator('.dashboard-panel-corner')
      const buttons = map.getByTestId('dashboard-panel-enlarge')
      /** The buttons of the panel that can be seen, and all be clicked */
      const expectOneSet = async () => {
        await expect(buttons.filter({ visible: true })).toHaveCount(1)
        await expect(corner).toHaveCount(0)
        await expect
          .poll(() => isHit(buttons.filter({ visible: true })))
          .toBe(true)
      }
      await expectOneSet()

      // What a dashboard action of the schematic sends: a location of the map
      await panel(panelNames.schematic)
        .locator('schematic-status-display')
        .evaluate((element) =>
          element.dispatchEvent(
            new CustomEvent('action', {
              detail: {
                panelId: 'pumps',
                objectId: 'pump-1',
                results: [
                  { type: 'WEBOC_DASHBOARD', map: { locationId: 'buoy' } },
                ],
              },
            }),
          ),
        )
      const close = map.getByRole('button', { name: 'Close time series' })
      await expect(close).toBeVisible()
      await expectOneSet()

      const maximize = map.getByRole('button', { name: /maximi[sz]e/i })
      expect(await maximize.count()).toBe(width > 1700 ? 1 : 0)
      if (await maximize.count()) {
        // Wide enough for both: the chart can take all of the panel
        await maximize.click()
        await expectOneSet()
        await map
          .getByRole('button', { name: /restore|minimi[sz]e/i })
          .first()
          .click()
        await expectOneSet()
      } else {
        // The map takes the place of the chart, and back
        await map.getByRole('button', { name: 'Map', exact: true }).click()
        await expectOneSet()
        await map
          .getByRole('button', { name: 'Time series', exact: true })
          .click()
        await expect(close).toBeVisible()
        await expectOneSet()
      }

      // Enlarged, and restored, from where the buttons are
      await buttons.filter({ visible: true }).click()
      await expect(component.locator('.dashboard-panel--hidden')).toHaveCount(3)
      await expectOneSet()
      await buttons.filter({ visible: true }).click()
      await expect(component.locator('.dashboard-panel--hidden')).toHaveCount(0)
      await expectOneSet()
    })
  }

  test('the focus goes along when the buttons of a schematic move to the toolbar of its chart', async ({
    mount,
    page,
  }) => {
    const { panel } = await mountDashboard(mount, { schematic: true })
    const schematic = panel(panelNames.schematic)
    await expect(schematic.locator('.dashboard-panel-corner')).toBeVisible()
    await schematic.locator('schematic-status-display').evaluate((element) =>
      element.dispatchEvent(
        new CustomEvent('action', {
          detail: {
            panelId: 'pumps',
            objectId: 'pump-1',
            results: [{ type: 'PI', requests: [] }],
          },
        }),
      ),
    )
    await schematic
      .getByRole('button', { name: 'Display', exact: true })
      .click()
    const showChart = schematic.getByRole('button', {
      name: 'Time series',
      exact: true,
    })
    await expect(showChart).toBeVisible()
    const button = schematic.getByTestId('dashboard-panel-enlarge')

    // Enlarged there is room for both: the buttons are with the chart
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(showChart).toHaveCount(0)
    await expect(button).toHaveAccessibleName(`Restore ${panelNames.schematic}`)
    await expect(button).toBeFocused()
    // And back, to the toolbar of the schematic
    await page.keyboard.press('Enter')
    await expect(showChart).toBeVisible()
    await expect(button).toHaveAccessibleName(`Enlarge ${panelNames.schematic}`)
    await expect(button).toBeFocused()
  })

  test('the system monitor has the button in its title row, clear of the table', async ({
    mount,
  }) => {
    const { panel, enlarge, restore } = await mountDashboard(mount, {
      systemMonitor: true,
    })
    const monitor = panel(panelNames.systemMonitor)
    await expect(
      monitor.getByRole('cell', { name: 'Rainfall', exact: true }),
    ).toBeVisible()
    await expect(monitor.locator('.dashboard-panel-corner')).toHaveCount(0)
    const button = enlarge(panelNames.systemMonitor)
    await expect(button).toHaveCount(1)
    const buttonBox = await box(button)
    const title = await box(monitor.getByText('Import/Export status'))
    expect(buttonBox.y).toBeLessThan(title.y + title.height)
    expect(buttonBox.y + buttonBox.height).toBeGreaterThan(title.y)
    const table = await box(monitor.getByRole('table'))
    expect(buttonBox.y + buttonBox.height).toBeLessThanOrEqual(table.y)

    // Every column header can be reached, also the last ones
    await button.click()
    await expect(restore(panelNames.systemMonitor)).toBeFocused()
    for (const name of ['Files successful', 'Failed files']) {
      const header = monitor.getByRole('columnheader', { name })
      await expect(header).toBeVisible()
      expect(await isHit(header)).toBe(true)
    }
  })

  test('the corner buttons do not flash while the settings load', async ({
    mount,
    page,
  }) => {
    let release = () => {}
    const settings = new Promise<void>((resolve) => (release = resolve))
    await mockDashboardWebService(page, { settings })
    const component = await mount(dashboardStory)
    const chart = component.locator('[data-testid="dashboard-panel"]').first()
    // The panel without settings is ready, the chart waits for its settings
    await expect(
      component.getByRole('button', {
        name: `Enlarge ${panelNames.embedded}`,
      }),
    ).toBeVisible()
    await expect(chart.locator('.dashboard-panel-corner')).toHaveCount(0)
    const seen = await chart.evaluateHandle((element) => {
      const found = { corner: false }
      new MutationObserver(() => {
        if (element.querySelector('.dashboard-panel-corner')) {
          found.corner = true
        }
      }).observe(element, { childList: true, subtree: true })
      return found
    })
    release()
    await expect(
      chart.getByRole('button', { name: `Enlarge ${panelNames.chart}` }),
    ).toBeVisible()
    await expect(chart.getByRole('heading')).toBeVisible()
    expect(await seen.evaluate((found) => found.corner)).toBe(false)
  })

  test('the name of a report is not shown twice', async ({ mount }) => {
    // A report with the name of its node
    const component = await mount(dashboardStory, {
      reportNodeName: 'Daily bulletin',
    })
    const report = component.getByRole('region', { name: 'Daily bulletin' })
    await expect(report.getByRole('heading')).toHaveClass(/sr-only/)
    // Once to see, and once more as the heading
    await expect(
      report.getByText('Daily bulletin', { exact: true }),
    ).toHaveCount(2)
    await expect(
      report.getByText('Daily bulletin', { exact: true }).last(),
    ).toBeVisible()
  })

  // Two panels next to each other, each of the given width
  for (const width of [380, 560, 840]) {
    test(`the buttons of the panels stay whole in panels of ${width}px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: 2 * width + 80, height: 720 })
      const { panel, enlarge } = await mountDashboard(mount, {
        width: 2 * width + 12,
      })
      for (const name of [
        panelNames.chart,
        panelNames.dynamicReport,
        panelNames.report,
      ]) {
        const region = await box(panel(name))
        expect(Math.abs(region.width - width)).toBeLessThan(8)
        const button = await box(enlarge(name))
        expect(button.x).toBeGreaterThanOrEqual(region.x)
        expect(button.x + button.width).toBeLessThanOrEqual(
          region.x + region.width,
        )
        const fullDisplayButton = panel(name).getByRole('button', {
          name: `Open ${name} in full display`,
          exact: true,
        })
        // The first that goes into the menu of a panel without room for it
        const menu = panel(name).getByRole('button', {
          name: `More for ${name}`,
        })
        await expect(fullDisplayButton.or(menu).first()).toBeVisible()
        if (width === 380 && (await menu.isVisible())) continue
        const fullDisplay = await box(fullDisplayButton)
        expect(fullDisplay.x).toBeGreaterThanOrEqual(region.x)
        expect(fullDisplay.x + fullDisplay.width).toBeLessThanOrEqual(button.x)
        expect(Math.abs(fullDisplay.y - button.y)).toBeLessThan(1)
      }
    })
  }

  test('a long name gives way in a chart panel of 380px and adds no row', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 860, height: 720 })
    const toolbar = (root: Locator) =>
      root
        .locator('[data-testid="dashboard-panel"]')
        .first()
        .locator('[data-name="ui-toolbar"]')
    const short = await mountDashboard(mount, { width: 772 })
    const height = (await box(toolbar(short.component))).height
    await short.component.unmount()

    const component = await mount(dashboardStory, {
      width: 772,
      overviewNodeName: longName,
    })
    const name = `${longName} · Charts`
    const button = component.getByRole('button', { name: `Enlarge ${name}` })
    await expect(button).toBeVisible()
    expect((await box(toolbar(component))).height).toBe(height)
    const heading = component.getByRole('heading', { name })
    expect(
      await heading.evaluate(
        (element) => element.scrollWidth > element.clientWidth,
      ),
    ).toBe(true)
    const region = await box(component.getByRole('region', { name }))
    const enlarge = await box(button)
    expect(enlarge.x + enlarge.width).toBeLessThanOrEqual(
      region.x + region.width,
    )
  })

  test('a panel is enlarged over the dashboard and restored with its button', async ({
    mount,
  }) => {
    const { component, panel, enlarge, restore } = await mountDashboard(mount)
    const before = await box(panel(panelNames.report))
    const others = [panelNames.chart, panelNames.dynamicReport]
    const sizes = await Promise.all(others.map((name) => box(panel(name))))

    await enlarge(panelNames.report).click()
    const button = restore(panelNames.report)
    await expect(button).toBeFocused()
    const grid = await box(component.locator('.dashboard-container'))
    await expect
      .poll(async () => (await box(panel(panelNames.report))).width)
      .toBeGreaterThan(grid.width - 12)
    const enlarged = await box(panel(panelNames.report))
    expect(enlarged.height).toBeGreaterThan(grid.height - 12)

    // The other panels are out of sight and reach, and keep their size
    const hidden = component.locator('.dashboard-panel--hidden')
    await expect(hidden).toHaveCount(3)
    for (const [index, name] of others.entries()) {
      const region = component.locator('section', {
        has: component.page().getByRole('heading', {
          name,
          exact: true,
          includeHidden: true,
        }),
      })
      await expect(region).toBeHidden()
      expect(await box(region)).toEqual(sizes[index])
    }
    expect(
      await hidden.evaluateAll((elements) =>
        elements.every((element) => (element as HTMLElement).inert),
      ),
    ).toBe(true)

    await button.click()
    await expect(enlarge(panelNames.report)).toBeFocused()
    await expect(hidden).toHaveCount(0)
    await expect
      .poll(async () => await box(panel(panelNames.report)))
      .toEqual(before)
  })

  for (const [rows, name] of [
    ['400px 400px', 'that scrolls'],
    ['auto 1fr', 'with rows as high as their content'],
  ]) {
    test(`a panel of a dashboard ${name} fills the visible area, and the rest stays as it was`, async ({
      mount,
      page,
    }) => {
      await mockDashboardWebService(page, {
        css: `.dashboard-container {
          grid-template-areas: 'a b' 'c d';
          grid-template-columns: 1fr 1fr;
          grid-template-rows: ${rows};
          overflow: auto;
        }`,
      })
      const { component, panel, enlarge, restore } = await mountDashboard(mount)
      const grid = component.locator('.dashboard-container')
      // To the end, where the report panel is
      await grid.evaluate((element) => (element.scrollTop = 10_000))
      const scrollTop = await grid.evaluate((element) => element.scrollTop)
      const area = await box(component.locator('.dashboard-area'))
      const all = component.locator('[data-testid="dashboard-panel"]')
      const boxes = () =>
        all.evaluateAll((panels) =>
          panels.map((element) => {
            const { x, y, width, height } = element.getBoundingClientRect()
            return [x, y, width, height].map(Math.round)
          }),
        )
      const before = await boxes()

      await enlarge(panelNames.report).click()
      await expect(restore(panelNames.report)).toBeFocused()
      await expect(restore(panelNames.report)).toBeInViewport({ ratio: 1 })
      const enlarged = await box(panel(panelNames.report))
      expect(Math.abs(enlarged.x - area.x)).toBeLessThan(3)
      expect(Math.abs(enlarged.y - area.y)).toBeLessThan(3)
      expect(Math.abs(enlarged.width - area.width)).toBeLessThan(6)
      expect(Math.abs(enlarged.height - area.height)).toBeLessThan(6)
      // The hidden panels did not move or change size
      const during = await boxes()
      expect(during.filter((_, index) => index !== 2)).toEqual(
        before.filter((_, index) => index !== 2),
      )

      await restore(panelNames.report).click()
      await expect(enlarge(panelNames.report)).toBeFocused()
      expect(await grid.evaluate((element) => element.scrollTop)).toBe(
        scrollTop,
      )
      expect(await boxes()).toEqual(before)
    })
  }

  test('the hidden panels keep their share when the dashboard shrinks under an enlarged panel', async ({
    mount,
  }) => {
    const { component, enlarge, restore } = await mountDashboard(mount)
    const widths = () =>
      component
        .locator('[data-testid="dashboard-panel"]')
        .evaluateAll((panels) =>
          panels.map((panel) =>
            Math.round(panel.getBoundingClientRect().width),
          ),
        )
    await component.update({ width: 800 })
    await expect.poll(async () => (await widths())[0]).toBeLessThan(420)
    const narrow = await widths()
    await component.update({ width: 1100 })
    await expect.poll(async () => (await widths())[0]).toBeGreaterThan(500)

    await enlarge(panelNames.report).click()
    await expect(restore(panelNames.report)).toBeFocused()
    await component.update({ width: 800 })
    // The other panels are as wide as without an enlarged panel
    // The other panels are as wide as without an enlarged panel, but for the
    // gap of the grid, which does not shrink with it
    const difference = async () => {
      const now = await widths()
      return Math.max(
        ...[0, 1, 3].map((index) => Math.abs(now[index] - narrow[index])),
      )
    }
    await expect.poll(difference).toBeLessThan(3)

    await restore(panelNames.report).click()
    await expect.poll(widths).toEqual(narrow)
  })

  test('Escape restores the panels while the time slider has the focus', async ({
    mount,
    page,
  }) => {
    const { component, enlarge } = await mountDashboard(mount, { map: true })
    await enlarge(panelNames.chart).click()
    await component.getByRole('slider').focus()
    await page.keyboard.press('Escape')
    await expect(component.locator('.dashboard-panel--enlarged')).toHaveCount(0)
  })

  test('the hidden panels are not in the tab order', async ({
    mount,
    page,
  }) => {
    const { component, enlarge, restore } = await mountDashboard(mount)
    await enlarge(panelNames.report).click()
    await expect(restore(panelNames.report)).toBeFocused()
    const visited: string[] = []
    for (let step = 0; step < 12; step++) {
      await page.keyboard.press('Tab')
      visited.push(
        await page.evaluate(() =>
          document.activeElement?.closest('.dashboard-panel--hidden')
            ? 'hidden'
            : 'visible',
        ),
      )
    }
    expect(visited).not.toContain('hidden')
    await expect(component.locator('.dashboard-panel--enlarged')).toHaveCount(1)
  })

  test('the panels are not mounted again', async ({ mount }) => {
    const { component, panel, enlarge, restore } = await mountDashboard(mount)
    // Marks on the elements are lost when a panel is made again
    await component.evaluate((root) => {
      root
        .querySelectorAll('[data-testid="dashboard-panel"] > *')
        .forEach((element) => ((element as any).storyMark = true))
    })
    const frame = panel(panelNames.embedded).locator('iframe')
    await frame.evaluate((element: HTMLIFrameElement) => {
      element.contentDocument!.body.textContent = 'Scrolled and zoomed'
    })

    await enlarge(panelNames.chart).click()
    await restore(panelNames.chart).click()
    await expect(enlarge(panelNames.chart)).toBeVisible()

    const marks = await component.evaluate((root) =>
      [...root.querySelectorAll('[data-testid="dashboard-panel"] > *')].map(
        (element) => (element as any).storyMark === true,
      ),
    )
    expect(marks.length).toBeGreaterThanOrEqual(4)
    expect(marks.every(Boolean)).toBe(true)
    // An iframe that is moved or made again loads again and loses its page
    expect(
      await frame.evaluate(
        (element: HTMLIFrameElement) =>
          element.contentDocument!.body.textContent,
      ),
    ).toBe('Scrolled and zoomed')
  })

  test('Escape restores the panels', async ({ mount, page }) => {
    const { component, enlarge } = await mountDashboard(mount)
    await enlarge(panelNames.dynamicReport).click()
    await expect(component.locator('.dashboard-panel--enlarged')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(component.locator('.dashboard-panel--enlarged')).toHaveCount(0)
    await expect(enlarge(panelNames.dynamicReport)).toBeFocused()
  })

  test('Escape first closes an open menu', async ({ mount, page }) => {
    const { component, panel, enlarge } = await mountDashboard(mount)
    await enlarge(panelNames.chart).click()
    await panel(panelNames.chart)
      .getByRole('button', { name: 'Display 1', exact: true })
      .click()
    const menu = page.getByRole('dialog', { name: 'Plot selection' })
    await expect(menu).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(component.locator('.dashboard-panel--enlarged')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(component.locator('.dashboard-panel--enlarged')).toHaveCount(0)
  })

  test('Escape in the report editor does not restore the panels', async ({
    mount,
    page,
  }) => {
    const { component, panel, enlarge } = await mountDashboard(mount)
    await enlarge(panelNames.dynamicReport).click()
    const report = panel(panelNames.dynamicReport)
    await report.getByRole('button', { name: 'Edit', exact: true }).click()
    await report.locator('[contenteditable="true"]').first().click()
    await page.keyboard.press('Escape')
    await expect(component.locator('.dashboard-panel--enlarged')).toHaveCount(1)
  })

  test('another dashboard starts with all its panels', async ({ mount }) => {
    const { component, enlarge } = await mountDashboard(mount)
    await enlarge(panelNames.report).click()
    await expect(component.locator('.dashboard-panel--enlarged')).toHaveCount(1)
    await component.update({ dashboardId: 'another-dashboard' })
    await expect(component.locator('.dashboard-panel--enlarged')).toHaveCount(0)
    await expect(component.locator('.dashboard-panel--hidden')).toHaveCount(0)
  })

  test.describe('with a map', () => {
    test('the map toolbar names the panel and says for which time the map is', async ({
      mount,
    }) => {
      const { panel, enlarge } = await mountDashboard(mount, { map: true })
      const map = panel('Coast')
      await expect(map.getByRole('heading', { name: 'Coast' })).toBeVisible()
      // The layer has another name than the panel, so both are shown
      await expect(
        map.getByRole('button', { name: 'Layer information' }),
      ).toHaveText(/Currents/)
      const time = map.getByTestId('dashboard-panel-time')
      await expect(time.locator('.tw\\:sr-only')).toHaveText(
        /^valid 25 Dec 2026, \d{2}:00 \S+$/,
      )
      // The panel is 540px wide: the time without its date
      await expect(time.locator('[aria-hidden]')).toHaveText(/^\d{2}:00 \S+$/)

      // The buttons of the panel are the last of the toolbar
      const button = await box(enlarge('Coast'))
      const header = await box(map.locator('.spatial-map-header'))
      const tools = await box(map.getByRole('group', { name: 'Map tools' }))
      expect(button.x).toBeGreaterThanOrEqual(tools.x + tools.width)
      expect(button.x + button.width).toBeLessThanOrEqual(
        header.x + header.width,
      )
      expect(button.y).toBeGreaterThanOrEqual(header.y)
      expect(button.y + button.height).toBeLessThanOrEqual(
        header.y + header.height,
      )
    })

    test('the time follows the time of the dashboard', async ({ mount }) => {
      const { component, panel } = await mountDashboard(mount, { map: true })
      const time = panel('Coast')
        .getByTestId('dashboard-panel-time')
        .locator('.tw\\:sr-only')
      await expect(time).toHaveText(/^valid /)
      const before = await time.textContent()
      await component.getByRole('button', { name: 'Next time step' }).click()
      await expect(time).not.toHaveText(before!)
      await expect(time).toHaveText(/^valid 25 Dec 2026, \d{2}:00 \S+$/)
    })

    test('a layer with the name of the panel is not named twice', async ({
      mount,
    }) => {
      const { panel } = await mountDashboard(mount, {
        map: true,
        mapNodeName: 'Currents',
      })
      const map = panel('Currents')
      await expect(map.getByRole('heading', { name: 'Currents' })).toHaveClass(
        /sr-only/,
      )
      await expect(
        map.getByRole('button', { name: 'Layer information' }),
      ).toHaveText(/Currents/)
      await expect(map.getByTestId('dashboard-panel-time')).toBeVisible()
    })

    test('without the map toolbar the name and the button are map controls', async ({
      mount,
    }) => {
      const { component, panel, enlarge, restore } = await mountDashboard(
        mount,
        { map: true, layout: 'classic' },
      )
      const map = panel('Coast')
      await expect(map.locator('.spatial-map-header')).toBeHidden()
      await expect(map.getByRole('heading', { name: 'Coast' })).toBeVisible()
      await expect(map.getByTestId('dashboard-panel-time')).toBeVisible()
      await enlarge('Coast').click()
      await expect(restore('Coast')).toBeFocused()
      await expect(component.locator('.dashboard-panel--hidden')).toHaveCount(3)
    })

    for (const layout of ['framed', 'classic']) {
      test(`a long name gives way in a map panel of 380px, ${layout}`, async ({
        mount,
        page,
      }) => {
        await page.setViewportSize({ width: 860, height: 720 })
        const short = await mountDashboard(mount, {
          map: true,
          layout,
          width: 772,
        })
        // In a narrow panel the controls are above the map in both layouts
        const header = '.spatial-map-header'
        const height = (await box(short.panel('Coast').locator(header))).height
        await short.component.unmount()

        const { panel, enlarge } = await mountDashboard(mount, {
          map: true,
          layout,
          width: 772,
          mapNodeName: longName,
        })
        const map = panel(longName)
        const region = await box(map)
        // No extra row for the long name
        expect((await box(map.locator(header))).height).toBe(height)
        // Shortened inside the panel, and still the name of the panel
        const heading = map.getByRole('heading', { name: longName })
        const name = await box(heading)
        expect(name.x).toBeGreaterThanOrEqual(region.x)
        expect(name.x + name.width).toBeLessThanOrEqual(region.x + region.width)
        const button = await box(enlarge(longName))
        expect(button.x + button.width).toBeLessThanOrEqual(
          region.x + region.width,
        )
        await expect(heading).toHaveAttribute('tabindex', '0')
        await heading.focus()
        await page.keyboard.press('Tab')
        await page.keyboard.press('Shift+Tab')
        await expect(heading).toBeFocused()
        await expect(
          page.locator('[data-name="ui-tooltip"]:visible'),
        ).toHaveText(longName)
      })
    }

    test('an enlarged map keeps its place on the map', async ({ mount }) => {
      const { panel, enlarge, restore } = await mountDashboard(mount, {
        map: true,
      })
      const map = panel('Coast')
      const canvas = map.locator('canvas.maplibregl-canvas')
      await expect(canvas).toBeVisible()
      await canvas.evaluate((element) => ((element as any).storyMark = true))
      const small = await box(canvas)
      await enlarge('Coast').click()
      await expect
        .poll(async () => (await box(canvas)).width)
        .toBeGreaterThan(small.width * 1.5)
      await restore('Coast').click()
      await expect.poll(async () => (await box(canvas)).width).toBe(small.width)
      expect(
        await canvas.evaluate((element) => (element as any).storyMark),
      ).toBe(true)
    })
  })

  for (const theme of ['light', 'dark']) {
    for (const density of ['compact', 'touch']) {
      test(`has no accessibility violations, ${theme} ${density}`, async ({
        mount,
        page,
      }) => {
        const { enlarge } = await mountDashboard(mount, { theme, density })
        // The text of a report is black, also on the dark theme (R2-02), so
        // there the report is checked while it is hidden
        if (theme === 'light') await expectNoViolations(page)
        await enlarge(panelNames.chart).click()
        await expectNoViolations(page)
      })
    }
  }
})
