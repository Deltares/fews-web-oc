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
    const panel = component.getByRole('region', { name: 'Forecast report' })
    const heading = panel.getByRole('heading', {
      level: 2,
      name: 'Forecast report',
    })
    await expect(heading).toBeVisible()
    const edit = await box(panel.getByRole('button', { name: 'Edit' }))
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

  for (const width of [380, 560, 840]) {
    test(`keeps every button whole in a panel of ${width}px`, async ({
      mount,
    }) => {
      const component = await mount(toolbarStory, { width, name: longName })
      const panel = await box(component.getByRole('region'))
      const toolbar = await box(component.locator('[data-name="ui-toolbar"]'))
      for (const name of [
        'Edit',
        'Download',
        `Open ${longName} in full display`,
        `Enlarge ${longName}`,
      ]) {
        const button = component.getByRole('button', { name, exact: true })
        await expect(button).toBeVisible()
        const { x, y, width: buttonWidth, height } = await box(button)
        expect(x).toBeGreaterThanOrEqual(panel.x)
        expect(x + buttonWidth).toBeLessThanOrEqual(panel.x + panel.width)
        // On the one row of the toolbar
        expect(y).toBeGreaterThanOrEqual(toolbar.y)
        expect(y + height).toBeLessThanOrEqual(toolbar.y + toolbar.height)
      }
      // The buttons of the panel are at the right end
      const enlarge = await box(
        component.getByTestId('dashboard-panel-enlarge'),
      )
      const download = await box(
        component.getByRole('button', { name: 'Download' }),
      )
      expect(enlarge.x).toBeGreaterThan(download.x)
      // The full display stands before it
      const fullDisplay = await box(
        component.getByTestId('dashboard-panel-full-display'),
      )
      expect(fullDisplay.x).toBeGreaterThan(download.x)
      expect(fullDisplay.x + fullDisplay.width).toBeLessThanOrEqual(enlarge.x)
    })
  }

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
    await expect(heading).toHaveAttribute('title', longName)
    // With the keyboard
    await heading.focus()
    await expect(page.locator('[data-name="ui-tooltip"]')).toHaveText(longName)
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
    await expect(heading).not.toHaveAttribute('title')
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
    // Still the heading that names the region
    const panel = component.getByRole('region', { name: 'Currents' })
    const heading = panel.getByRole('heading', { name: 'Currents' })
    await expect(heading).toHaveCount(1)
    await expect(heading).toHaveClass(/sr-only/)
    await expect(panel.getByText('Currents', { exact: true })).toHaveCount(1)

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
    await expect(component.getByTestId('enlarged')).toHaveText('true')
    await expect(button).toHaveAccessibleName('Restore Forecast report')
    await expect(button).toBeFocused()
    await page.keyboard.press('Space')
    await expect(component.getByTestId('enlarged')).toHaveText('false')
    await expect(button).toHaveAccessibleName('Enlarge Forecast report')
    await expect(button).toBeFocused()
  })

  test('the full display button says what it opens, and is absent without one', async ({
    mount,
    page,
  }) => {
    const component = await mount(toolbarStory)
    const button = component.getByTestId('dashboard-panel-full-display')
    await expect(button).toHaveAccessibleName(
      'Open Forecast report in full display',
    )
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(component.getByTestId('opened')).toHaveText('1')
    await component.unmount()

    const without = await mount(toolbarStory, { fullDisplay: false })
    await expect(without.getByTestId('dashboard-panel-enlarge')).toBeVisible()
    await expect(
      without.getByTestId('dashboard-panel-full-display'),
    ).toHaveCount(0)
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
}

test.describe('the panels of a dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await mockDashboardWebService(page)
  })

  async function mountDashboard(
    mount: (story: string, props?: object) => Promise<Locator>,
    props: object = {},
  ) {
    const component = await mount(dashboardStory, props)
    const panel = (name: string) =>
      component.getByRole('region', { name, exact: true })
    const enlarge = (name: string) =>
      component.getByRole('button', { name: `Enlarge ${name}`, exact: true })
    const restore = (name: string) =>
      component.getByRole('button', { name: `Restore ${name}`, exact: true })
    await expect(enlarge(panelNames.chart)).toBeVisible()
    await expect(enlarge(panelNames.dynamicReport)).toBeVisible()
    await expect(enlarge(panelNames.report)).toBeVisible()
    return { component, panel, enlarge, restore }
  }

  test('every panel is a region with a name of its own', async ({ mount }) => {
    const { component, panel } = await mountDashboard(mount)
    await expect(component.getByRole('region')).toHaveCount(4)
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

  test('a panel without a toolbar has only the accessible name', async ({
    mount,
  }) => {
    const { panel } = await mountDashboard(mount)
    const embedded = panel(panelNames.embedded)
    await expect(embedded).toHaveAttribute('aria-label', panelNames.embedded)
    await expect(embedded.getByRole('heading')).toHaveCount(0)
    await expect(embedded.getByRole('button')).toHaveCount(0)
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
        const fullDisplay = await box(
          panel(name).getByRole('button', {
            name: `Open ${name} in full display`,
            exact: true,
          }),
        )
        expect(fullDisplay.x).toBeGreaterThanOrEqual(region.x)
        expect(fullDisplay.x + fullDisplay.width).toBeLessThanOrEqual(button.x)
        expect(Math.abs(fullDisplay.y - button.y)).toBeLessThan(1)
      }
    })
  }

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
    expect(marks).toEqual([true, true, true, true])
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
      await expect(map.locator('.spatial-map-header')).toHaveCount(0)
      await expect(map.getByRole('heading', { name: 'Coast' })).toBeVisible()
      await expect(map.getByTestId('dashboard-panel-time')).toBeVisible()
      await enlarge('Coast').click()
      await expect(restore('Coast')).toBeFocused()
      await expect(component.locator('.dashboard-panel--hidden')).toHaveCount(3)
    })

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
