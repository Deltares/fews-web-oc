import { test, expect, type Locator } from '@playwright/test'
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
