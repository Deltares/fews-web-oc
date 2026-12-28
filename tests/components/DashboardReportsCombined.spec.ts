import { test, expect, type Locator } from '@playwright/test'
import { expectNoViolations } from './axe'
import { mockDashboardWebService } from './dashboardMocks'

/**
 * The panels of a dashboard together with the report toolbar, the dynamic
 * report workspace and the question about unsaved work.
 */
const story = 'dashboard/DashboardDisplay/Panels'
const names = {
  dynamicReport: 'River overview · Dynamic report',
  report: 'Bulletin',
  schematic: 'Pumping station',
}

type Mount = (story: string, props?: object) => Promise<Locator>

async function mountDashboard(mount: Mount, props: object = {}) {
  const component = await mount(story, props)
  const panel = (name: string) =>
    component.locator('[data-testid="dashboard-panel"]', {
      has: component.page().locator(`h2:text-is("${name}")`),
    })
  return { component, panel }
}

/** Whether a click in the middle of the element would reach it */
const isHit = (locator: Locator) =>
  locator.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect()
    const hit = document.elementFromPoint(x + width / 2, y + height / 2)
    return element.contains(hit)
  })

/** One set of panel buttons, in a toolbar, that can be clicked */
async function expectOneSetOfButtons(panel: Locator) {
  const enlarge = panel.getByTestId('dashboard-panel-enlarge')
  await expect(enlarge).toHaveCount(1)
  await expect(panel.getByTestId('dashboard-panel-full-display')).toHaveCount(1)
  await expect(panel.locator('.dashboard-panel-corner')).toHaveCount(0)
  await expect(
    panel
      .locator('[data-name="ui-toolbar"]')
      .getByTestId('dashboard-panel-enlarge'),
  ).toHaveCount(1)
  for (const button of await panel
    .locator('.dashboard-panel-actions')
    .getByRole('button')
    .all()) {
    await expect.poll(() => isHit(button)).toBe(true)
  }
}

test.describe('a report panel always has its name and buttons', () => {
  for (const [name, options, text] of [
    [
      'none of the controls of the toolbar is switched on',
      {
        reportSettings: {
          reportName: false,
          analysisTimes: false,
          downloadReport: false,
          nonCurrentReports: false,
        },
      },
      'Bulletin of today',
    ],
    ['the reports cannot be loaded', { reports: 'error' }, undefined],
    ['there is no report', { reports: 'none' }, undefined],
  ] as const) {
    test(`when ${name}`, async ({ mount, page }) => {
      await mockDashboardWebService(page, options)
      const { panel } = await mountDashboard(mount)
      const report = panel(names.report)
      await expect(
        report.getByRole('heading', { level: 2, name: names.report }),
      ).toBeVisible()
      await expectOneSetOfButtons(report)
      if (text) {
        await expect(
          report.locator('iframe').contentFrame().getByText(text),
        ).toBeVisible()
        // Nothing else in the toolbar
        await expect(report.getByRole('combobox')).toHaveCount(0)
        await expect(
          report.getByRole('button', { name: 'Download report' }),
        ).toHaveCount(0)
      } else {
        // The state of the report is said below the toolbar
        await expect(report.locator('iframe')).toHaveCount(0)
      }
      // The buttons work from there
      await report.getByTestId('dashboard-panel-enlarge').click()
      await expect(
        report.getByRole('button', { name: `Restore ${names.report}` }),
      ).toBeFocused()
      await expectOneSetOfButtons(report)
    })
  }

  test('while the reports load', async ({ mount, page }) => {
    await mockDashboardWebService(page)
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/test-fews/**/reports**', async (route) => {
      await held
      await route.fallback()
    })
    const { panel } = await mountDashboard(mount)
    const report = panel(names.report)
    await expect(
      report.getByRole('heading', { level: 2, name: names.report }),
    ).toBeVisible()
    await expectOneSetOfButtons(report)
    release()
    await expect(
      report.locator('iframe').contentFrame().getByText('Bulletin of today'),
    ).toBeVisible()
    await expectOneSetOfButtons(report)
  })
})

test.describe('the rows of the report toolbar in a panel', () => {
  const longNode = 'Forecast bulletin of the northern catchments'
  const longReport = 'Daily bulletin of the regional forecasting centre'
  const cases = [
    { name: 'short names', props: {}, options: {}, rows: [2, 1, 1] },
    {
      name: 'long names',
      props: { reportNodeName: longNode },
      options: { reportTitle: longReport },
      rows: [2, 2, 1],
    },
    {
      name: 'a report that is not current',
      props: {},
      options: { reportNotCurrent: true },
      rows: [2, 1, 1],
    },
    {
      name: 'an analysis time that cannot be chosen',
      props: {},
      options: {
        reportSettings: {
          reportName: true,
          analysisTimes: true,
          downloadReport: true,
          nonCurrentReports: false,
        },
      },
      rows: [2, 1, 1],
    },
  ]
  for (const { name, props, options, rows } of cases) {
    for (const [index, width] of [380, 560, 840].entries()) {
      test(`at most ${rows[index]} at ${width} px with ${name}`, async ({
        mount,
        page,
      }) => {
        await page.setViewportSize({ width: 1000, height: 1300 })
        // One column: a panel is as wide as the dashboard
        await mockDashboardWebService(page, {
          ...options,
          css: `.dashboard-container {
            grid-template-columns: 1fr;
            grid-template-rows: repeat(4, 280px);
            grid-template-areas: 'a' 'b' 'c' 'd';
            overflow: auto;
          }`,
        })
        const { component } = await mountDashboard(mount, { ...props, width })
        const report = component
          .locator('[data-testid="dashboard-panel"]')
          .nth(2)
        const toolbar = report.locator('[data-name="ui-toolbar"]')
        const time = report
          .getByRole('combobox', { name: 'Analysis time' })
          .or(report.getByTestId('report-analysis-time'))
        await expect(time).toBeVisible()
        await report.scrollIntoViewIfNeeded()

        // The rows: the different heights at which the controls are
        const rowCount = () =>
          toolbar.evaluate((element) => {
            const middles = [
              ...element.querySelectorAll(
                'h2:not(.tw\\:sr-only), button, [role="combobox"], [data-testid="report-analysis-time"]',
              ),
            ]
              .map((control) => control.getBoundingClientRect())
              .filter((box) => box.width > 0)
              .map((box) => Math.round((box.top + box.height / 2) / 10))
            return new Set(middles).size
          })
        await expect.poll(rowCount).toBeLessThanOrEqual(rows[index])
        const height = (await toolbar.boundingBox())!.height
        expect(height).toBeLessThanOrEqual(rows[index] === 1 ? 44 : 72)

        // The date and time of the analysis, in the time zone of the browser,
        // are not cut off
        await expect(time).toContainText(/25 Dec 2026, \d{2}:00 \S+/)
        const shown = await time.evaluate((element, whole) => {
          const text =
            [...element.querySelectorAll('*')].find(
              (part) =>
                part.children.length === 0 &&
                part.textContent?.includes('25 Dec 2026'),
            ) ?? element
          const range = document.createRange()
          range.selectNodeContents(text)
          // On a row of its own in a narrow panel the mark of the current
          // report may be shortened, but it still shows that there is one:
          // a report that is not current ends at its time zone
          const full = text.textContent ?? ''
          const mark = full.indexOf('·')
          const end = whole || mark < 0 ? full.length : mark + 3
          range.setStart(text.firstChild ?? text, 0)
          range.setEnd(text.firstChild ?? text, end)
          return {
            needed: range.getBoundingClientRect().width,
            room: text.getBoundingClientRect().width,
          }
        }, width > 380)
        expect(shown.room).toBeGreaterThanOrEqual(Math.floor(shown.needed))

        // The visible name of the panel stays readable: whole when it is
        // short, and else its first 12 characters at least
        const name = await report
          .getByTestId('dashboard-panel-name')
          .evaluate((heading) => {
            const style = getComputedStyle(heading)
            const sample = document.createElement('span')
            sample.textContent = '0'.repeat(12)
            sample.style.font = style.font
            sample.style.position = 'absolute'
            sample.style.whiteSpace = 'nowrap'
            document.body.append(sample)
            const minimum = sample.getBoundingClientRect().width
            sample.remove()
            const room =
              heading.clientWidth -
              Number.parseFloat(style.paddingLeft) -
              Number.parseFloat(style.paddingRight)
            return {
              isWhole: heading.scrollWidth <= heading.clientWidth,
              room,
              minimum,
            }
          })
        if (!name.isWhole) {
          expect(name.room).toBeGreaterThanOrEqual(Math.floor(name.minimum))
        }
        if (!(props as { reportNodeName?: string }).reportNodeName) {
          expect(name.isWhole).toBe(true)
        }

        // The panel keeps its name and its buttons, whatever is shortened
        await expect(report).toHaveAccessibleName(
          (props as { reportNodeName?: string }).reportNodeName ?? names.report,
        )
        await expectOneSetOfButtons(report)
      })
    }
  }

  const fixedTime = {
    reportName: true,
    analysisTimes: true,
    downloadReport: true,
    nonCurrentReports: false,
  }
  for (const [kind, reportSettings] of [
    ['can be chosen', undefined],
    ['cannot be chosen', fixedTime],
  ] as const) {
    test(`a report that is not current says so at 380 px, with a time that ${kind}`, async ({
      mount,
      page,
    }) => {
      const css = `.dashboard-container {
        grid-template-columns: 1fr;
        grid-template-rows: repeat(4, 280px);
        grid-template-areas: 'a' 'b' 'c' 'd';
        overflow: auto;
      }`
      await page.setViewportSize({ width: 1000, height: 1300 })
      await mockDashboardWebService(page, {
        css,
        reportSettings,
        reportNotCurrent: true,
      })
      const { component } = await mountDashboard(mount, { width: 380 })
      const report = component.locator('[data-testid="dashboard-panel"]').nth(2)
      await report.scrollIntoViewIfNeeded()

      // Not by colour or by what is missing: an icon with a name
      // A button like the others of the toolbar, also in its size for touch
      const mark = report.getByRole('button', {
        name: 'Not the current report',
      })
      await expect(mark).toBeVisible()
      await expect(mark.locator('[data-icon="mdi"]')).toBeVisible()
      expect(await isHit(mark)).toBe(true)
      const markBox = (await mark.boundingBox())!
      const downloadBox = (await report
        .getByRole('button', { name: 'Download report' })
        .boundingBox())!
      expect(markBox.width).toBe(downloadBox.width)
      expect(markBox.height).toBe(downloadBox.height)
      const tooltip = page.locator('[data-name="ui-tooltip"]', {
        hasText: 'Not the current report',
      })
      // A press shows the tooltip, as on a touch screen, and hides it again
      await mark.click()
      await expect(tooltip).toBeVisible()
      await mark.click()
      await expect(tooltip).toBeHidden()
      // On keyboard focus the tooltip says the same
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Tab')
      await expect(mark).toBeFocused()
      await expect(tooltip).toBeVisible()

      // Still two rows, with the date and time in full
      const toolbar = report.locator('[data-name="ui-toolbar"]')
      expect((await toolbar.boundingBox())!.height).toBeLessThanOrEqual(72)
      const time = report
        .getByRole('combobox', { name: 'Analysis time' })
        .or(report.getByTestId('report-analysis-time'))
      await expect(time).toContainText(/25 Dec 2026, \d{2}:00 \S+$/)
      const text = time.getByText('25 Dec 2026', { exact: false }).last()
      expect(
        await text.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true)
      await expectNoViolations(page)
    })
  }

  test('a current report has no such mark, in a panel of any width', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page)
    const { component, panel } = await mountDashboard(mount, { width: 760 })
    const report = panel(names.report)
    await expect(
      report.getByRole('combobox', { name: 'Analysis time' }),
    ).toBeVisible()
    await expect(component.getByTestId('report-not-current')).toHaveCount(0)
  })

  test('the toolbar of the full display is as it was', async ({ mount }) => {
    // The story of the reports display itself, not in a panel
    const component = await mount('views/ReportsDisplayView/Default')
    await expect(component.getByText('Analysis time')).toBeVisible()
    await expect(component.getByTestId('report-toolbar-end')).toHaveCSS(
      'display',
      'contents',
    )
  })
})

test.describe('a dynamic report panel with the workspace', () => {
  test('says once for which time the report is, also with edits and behind the dashboard', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page, { reportTimes: true })
    const { component, panel } = await mountDashboard(mount, { map: true })
    const report = panel(names.dynamicReport)
    const titleTime = report.getByTestId('dashboard-panel-time')
    const editState = report.getByTestId('report-edit-state')
    const slider = component.getByRole('slider')
    const hour = async () =>
      (await slider.getAttribute('aria-valuetext'))?.match(/\d{2}:00/)?.[0]

    // The time of the report that is shown is in the title
    await expect(titleTime).toBeVisible()
    const first = await hour()
    expect(first).toBeDefined()
    await expect(titleTime).toContainText(first!)
    await expect(editState).toHaveCount(0)
    await expectOneSetOfButtons(report)

    // With edits the workspace says the time; the title does not say it again
    await report.getByRole('button', { name: 'Edit', exact: true }).click()
    const editor = report.locator('[contenteditable="true"]')
    await editor.click()
    await page.keyboard.type('Checked by hand. ')
    await expect(editState).toContainText(first!)
    await expect(titleTime).toHaveCount(0)
    await expectOneSetOfButtons(report)

    // The dashboard moves on, the report with edits stays: still its time
    await component.getByRole('button', { name: 'Previous time step' }).click()
    await expect.poll(hour).not.toBe(first)
    await expect(editState).toContainText(first!)
    await expect(titleTime).toHaveCount(0)
    const toolbar = report.locator('[data-name="ui-toolbar"]').first()
    expect(
      (await toolbar.innerText()).split(first!).length - 1,
      'the time of the report in its toolbar',
    ).toBe(1)
    await expectOneSetOfButtons(report)
  })
})

test.describe('the question about unsaved work in a dashboard with panels', () => {
  /** A report with edits, and a schematic whose action replaces the report */
  async function mountWithEdits(
    mount: Mount,
    page: import('@playwright/test').Page,
  ) {
    await mockDashboardWebService(page)
    const mounted = await mountDashboard(mount, { swap: true })
    // Alone with its node, the panel has the name of the node
    const report = mounted.panel('River overview')
    await report.getByRole('button', { name: 'Edit', exact: true }).click()
    await report.locator('[contenteditable="true"]').click()
    await page.keyboard.type('Checked by hand. ')
    await expect(report.getByTestId('report-edit-state')).toBeVisible()
    const schematic = mounted.component.getByRole('region', {
      name: names.schematic,
      exact: true,
    })
    const swap = () =>
      schematic.locator('schematic-status-display').evaluate((element) =>
        element.dispatchEvent(
          new CustomEvent('action', {
            detail: {
              panelId: 'pumps',
              objectId: 'pump-1',
              results: [{ type: 'WEBOC_DASHBOARD', actionId: 'swap' }],
            },
          }),
        ),
      )
    const question = page.getByRole('dialog')
    return { ...mounted, report, schematic, swap, question }
  }

  test('enlarging and restoring never ask, and the panels keep their layout', async ({
    mount,
    page,
  }) => {
    const { component, report, schematic, question } = await mountWithEdits(
      mount,
      page,
    )
    const boxes = () =>
      component
        .locator('[data-testid="dashboard-panel"]')
        .evaluateAll((panels) =>
          panels.map((panel) => {
            const { x, y, width, height } = panel.getBoundingClientRect()
            return [x, y, width, height].map(Math.round)
          }),
        )
    // Four panels in two rows of two, nothing else in the grid
    const before = await boxes()
    expect(before).toHaveLength(4)
    expect(before[0][1]).toBe(before[1][1])
    expect(before[2][1]).toBe(before[3][1])
    expect(before[0][2]).toBe(before[3][2])
    expect(
      await component.locator('.dashboard-container > *').count(),
      'cards in the grid',
    ).toBe(4)

    for (const panel of [report, schematic]) {
      const button = panel.getByTestId('dashboard-panel-enlarge')
      await button.click()
      await expect(component.locator('.dashboard-panel--hidden')).toHaveCount(3)
      await expect(question).toHaveCount(0)
      // The placeholder keeps the place of the panel
      const during = await boxes()
      const index = panel === report ? 1 : 0
      expect(during.filter((_, at) => at !== index)).toEqual(
        before.filter((_, at) => at !== index),
      )
      await button.click()
      await expect(component.locator('.dashboard-panel--hidden')).toHaveCount(0)
      await expect(question).toHaveCount(0)
      expect(await boxes()).toEqual(before)
    }
    await expect(report.getByTestId('report-edit-state')).toBeVisible()
  })

  test('the question is in front of an enlarged panel, and Escape does not restore the panel behind it', async ({
    mount,
    page,
  }) => {
    const { component, report, schematic, swap, question } =
      await mountWithEdits(mount, page)
    await schematic.getByTestId('dashboard-panel-enlarge').click()
    const restore = schematic.getByRole('button', {
      name: `Restore ${names.schematic}`,
    })
    await expect(restore).toBeVisible()

    // The action would replace the report with edits
    await swap()
    await expect(question).toBeVisible()
    await expect(question).toBeInViewport({ ratio: 1 })
    for (const button of await question.getByRole('button').all()) {
      await expect.poll(() => isHit(button)).toBe(true)
    }

    // The question has to be answered (it is persistent): Escape does not
    // close it, and does not restore the panel behind it either
    await page.keyboard.press('Escape')
    await expect(question).toBeVisible()
    await expect(restore).toBeVisible()
    await expect(component.locator('.dashboard-panel--hidden')).toHaveCount(3)
    await question.getByRole('button', { name: 'Cancel' }).click()
    await expect(question).toHaveCount(0)
    // Still enlarged, and the report still has its edits
    await expect(restore).toBeVisible()
    await expect(component.locator('.dashboard-panel--hidden')).toHaveCount(3)
    await page.keyboard.press('Escape')
    await expect(component.locator('.dashboard-panel--hidden')).toHaveCount(0)
    await expect(report.getByTestId('report-edit-state')).toBeVisible()

    // Asked again, and answered: the report makes way
    await swap()
    await question.getByRole('button', { name: 'Discard changes' }).click()
    await expect(question).toHaveCount(0)
    await expect(
      component.locator('[data-testid="dashboard-panel"]'),
    ).toHaveCount(4)
    await expect(report).toHaveCount(0)
  })
})

test.describe('a report with edits in a panel behind an enlarged one', () => {
  const dashboardPath = '/topology/story/node/story-dashboard-node/dashboard'

  test('the question about leaving can be seen and answered, and Cancel leaves everything as it was', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page)
    const component = await mount('dashboard/DashboardDisplay/Routed')
    const route = component.getByTestId('route')
    const panel = (name: string) =>
      component.locator('[data-testid="dashboard-panel"]', {
        has: page.locator(`h2:text-is("${name}")`),
      })
    const report = panel(names.dynamicReport)
    const chart = 'River overview · Charts'
    await expect(route).toHaveText(dashboardPath)

    await report.getByRole('button', { name: 'Edit', exact: true }).click()
    const editor = report.locator('[contenteditable="true"]')
    await editor.click()
    await page.keyboard.type('Checked by hand. ')
    await expect(report.getByTestId('report-edit-state')).toBeVisible()

    // The report is behind the chart now, out of sight and out of reach
    await component
      .getByRole('button', { name: `Enlarge ${chart}`, exact: true })
      .click()
    const hidden = component.locator('.dashboard-panel--hidden')
    await expect(hidden).toHaveCount(3)
    await expect(report).toBeHidden()

    const question = page.getByRole('dialog')
    const leave = question.getByRole('button', { name: 'Leave' })
    const cancel = question.getByRole('button', { name: 'Cancel' })
    const goAway = component.getByRole('button', { name: 'Go away' })
    const fullDisplay = component.getByRole('button', {
      name: `Open ${chart} in full display`,
      exact: true,
    })
    /** As it was: the dashboard, the enlarged chart, the edits, the URL */
    const expectAsItWas = async () => {
      await expect(question).toBeHidden()
      await expect(route).toHaveText(dashboardPath)
      await expect(hidden).toHaveCount(3)
      await expect(editor).toContainText('Checked by hand.')
      // The page is not blocked
      expect(await isHit(goAway)).toBe(true)
      expect(await isHit(fullDisplay)).toBe(true)
    }

    // A link to another page
    await goAway.click()
    await expect(question).toBeVisible()
    expect(await isHit(leave)).toBe(true)
    expect(await isHit(cancel)).toBe(true)
    await cancel.click()
    await expectAsItWas()

    // The full display of the panel that is enlarged
    await fullDisplay.click()
    await expect(question).toBeVisible()
    expect(await isHit(cancel)).toBe(true)
    await cancel.click()
    await expectAsItWas()

    // Leave works as well, and is asked once
    await fullDisplay.click()
    await expect(question).toBeVisible()
    await leave.click()
    await expect(question).toBeHidden()
    await expect(page.getByText('Other page')).toBeVisible()
    await expect(route).toHaveText(
      '/topology/story/node/river-overview/series/plot-1?dashboard=story-dashboard-node',
    )
  })

  test('the full display still opens after the back button was pressed while the question was open', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page)
    // With a map, so that the dashboard has a time slider
    const component = await mount('dashboard/DashboardDisplay/Routed', {
      map: true,
    })
    const route = component.getByTestId('route')
    const report = component.locator('[data-testid="dashboard-panel"]', {
      has: page.locator(`h2:text-is("${names.dynamicReport}")`),
    })
    // A time chosen by hand: the dashboard has a time to leave behind
    await component.getByRole('button', { name: 'Next time step' }).click()
    await expect(route).toHaveText(new RegExp(`^${dashboardPath}\\?time=2026-`))
    const dashboardAddress = await route.innerText()
    await report.getByRole('button', { name: 'Edit', exact: true }).click()
    const editor = report.locator('[contenteditable="true"]')
    await editor.click()
    await page.keyboard.type('Checked by hand. ')
    await expect(report.getByTestId('report-edit-state')).toBeVisible()

    const question = page.getByRole('dialog')
    const fullDisplay = component.getByRole('button', {
      name: 'Open River overview · Charts in full display',
      exact: true,
    })
    await fullDisplay.click()
    await expect(question).toBeVisible()
    // The back button behind the question, and the user stays
    await component
      .getByRole('button', { name: 'Browser back' })
      .evaluate((button: HTMLElement) => button.click())
    await expect(question).toBeVisible()
    await question.getByRole('button', { name: 'Cancel' }).click()
    await expect(question).toBeHidden()
    await expect(route).toHaveText(dashboardAddress)
    await expect(editor).toContainText('Checked by hand.')

    // The full display still opens, with the time of the dashboard
    await fullDisplay.click()
    await expect(question).toBeVisible()
    await question.getByRole('button', { name: 'Leave' }).click()
    await expect(page.getByText('Other page')).toBeVisible()
    await expect(route).toHaveText(
      /^\/topology\/story\/node\/river-overview\/series\/plot-1\?dashboard=story-dashboard-node&time=2026-/,
    )
    // And back in the dashboard, at that time
    await component.getByRole('button', { name: 'Browser back' }).click()
    await expect(route).toHaveText(dashboardAddress)
    await expect(fullDisplay).toBeVisible()
  })

  test('the link leaves when the user says so', async ({ mount, page }) => {
    await mockDashboardWebService(page)
    const component = await mount('dashboard/DashboardDisplay/Routed')
    const report = component.locator('[data-testid="dashboard-panel"]', {
      has: page.locator(`h2:text-is("${names.dynamicReport}")`),
    })
    await report.getByRole('button', { name: 'Edit', exact: true }).click()
    await report.locator('[contenteditable="true"]').click()
    await page.keyboard.type('Checked by hand. ')
    await expect(report.getByTestId('report-edit-state')).toBeVisible()
    await component
      .getByRole('button', {
        name: 'Enlarge River overview · Charts',
        exact: true,
      })
      .click()
    await expect(report).toBeHidden()

    await component.getByRole('button', { name: 'Go away' }).click()
    const question = page.getByRole('dialog')
    await question.getByRole('button', { name: 'Leave' }).click()
    await expect(component.getByTestId('route')).toHaveText('/other')
    await expect(page.getByText('Other page')).toBeVisible()
    await expect(question).toBeHidden()
  })
})
