import { expect, test, type Locator, type Page } from '@playwright/test'

test.use({ timezoneId: 'UTC' })

const marksOf = (component: Locator | Page, name: string) =>
  component.getByRole('navigation', { name }).locator('[data-mark]')

/** The row is the first one in view, in a table below its header */
async function expectAtTop(row: Locator, headerHeight = 0) {
  await expect
    .poll(() =>
      row.evaluate((el, height) => {
        let scroller = el.parentElement!
        while (getComputedStyle(scroller).overflowY !== 'auto')
          scroller = scroller.parentElement!
        const top = scroller.getBoundingClientRect().top + height
        return Math.abs(el.getBoundingClientRect().top - top)
      }, headerHeight),
    )
    .toBeLessThan(2)
}

const headerHeightOf = async (component: Locator) =>
  (await component.locator('thead').boundingBox())!.height

test('thresholds: a mark for each level, in its colour', async ({
  mount,
  page,
}) => {
  await mount('sidepanel/ThresholdsSidePanel/ManyCrossings')
  await page.getByRole('button', { name: 'Thresholds overview' }).click()
  const panel = page.getByRole('complementary', { name: 'Thresholds overview' })
  await panel.getByRole('button', { name: 'This node' }).click()

  const marks = marksOf(panel, 'Go to a level')
  await expect(marks).toHaveCount(3)
  await expect(marks.nth(0)).toHaveAccessibleName(
    'Extraordinary state of defence · 3 locations',
  )
  await expect(marks.nth(1)).toHaveAccessibleName('severity 2 · 8 locations')
  await expect(marks.nth(1).locator('span')).toHaveCSS(
    'background-color',
    'rgb(242, 245, 169)',
  )
  // The edge that makes a light colour visible
  await expect(marks.nth(1).locator('span')).not.toHaveCSS('box-shadow', 'none')

  await marks.nth(2).click()
  await expectAtTop(panel.locator('[data-index="11"]'))
  await expect(marks.nth(2)).toHaveAttribute('aria-current', 'true')

  // With the arrow keys, from the one tab stop
  await marks.nth(2).press('ArrowUp')
  await marks.nth(1).press('Enter')
  await expectAtTop(panel.locator('[data-index="3"]'))

  // One level has nowhere to go to, and three rows do not scroll
  const list = panel.locator('[data-name="ui-virtual-list"]')
  await expect(list).toHaveCSS('padding-left', '16px')
  await panel.getByRole('button', { name: /^Level: Extraordinary/ }).click()
  await expect(marks).toHaveCount(0)
  await expect(list).toHaveCSS('padding-left', '0px')
})

test('task overview: marks days and failed tasks', async ({ mount }) => {
  const component = await mount(
    'components/sidepanel/TaskOverviewSidePanel/Days',
  )
  const marks = marksOf(component, 'Go to a day or a failed task')
  // One current day, three others, and two places with failed tasks
  await expect(marks).toHaveCount(6)
  await expect(marks.nth(0)).toHaveAccessibleName(
    /^Current, Wed,? 14 Jan · 3 tasks dispatched$/,
  )
  await expect(marks.nth(2)).toHaveAccessibleName(
    /^Non-current, Tue,? 13 Jan · 1 failed, 12 tasks dispatched$/,
  )
  await expect(marks.nth(3)).toHaveAccessibleName(
    /^Import · T0 13 Jan.* 1 failed$/,
  )
  await expect(marks.nth(5)).toHaveAccessibleName(/2 failed$/)

  await marks.nth(3).click()
  const failed = component.locator('[data-index]', { hasText: 'Task 12' })
  await expectAtTop(failed)

  // A folded heading keeps its mark, without the tasks it does not show
  await marks.nth(1).click()
  await component
    .getByRole('button', { name: 'Non-current', exact: true })
    .click()
  await expect(marks).toHaveCount(0)
})

test('task overview: no marks and no margin for a list that fits', async ({
  mount,
}) => {
  const component = await mount(
    'components/sidepanel/TaskOverviewSidePanel/Days',
  )
  const list = component.locator('[data-name="ui-virtual-list"]')
  await expect(list).toHaveCSS('padding-left', '16px')
  await component.getByTestId('panel').evaluate((el) => {
    el.style.height = '3000px'
  })
  await expect(marksOf(component, 'Go to a day or a failed task')).toHaveCount(
    0,
  )
  await expect(list).toHaveCSS('padding-left', '0px')
})

/** What FEWS answers: a current run and `count` older ones */
async function mockRuns(page: Page, count: number) {
  const taskRuns = Array.from({ length: count + 1 }, (_, i) => {
    const time = Date.now() - i * 30 * 60 * 1000
    const at = (minutes: number) =>
      new Date(time + minutes * 60 * 1000).toISOString()
    return {
      id: `run-${i}`,
      forecast: true,
      current: i === 0,
      status: 'completed fully successful',
      workflowId: 'wf-forecast',
      time0: at(0),
      dispatchTime: at(1),
      completionTime: at(5),
      outputStartTime: at(-600),
      outputEndTime: at(600),
      user: 'forecaster',
      description: i % 2 ? 'Upper reach' : 'Lower reach',
      fssId: 'fss-1',
    }
  })
  await page.route('**/test-fews/**', (route) =>
    route.fulfill({
      json: {
        taskRuns,
        workflows: [{ id: 'wf-forecast', name: 'Forecast workflow' }],
        moduleRunTimes: [],
        whatIfTemplates: [],
      },
    }),
  )
}

test('non-current data: a mark for each day under a heading', async ({
  mount,
  page,
}) => {
  await mockRuns(page, 30)
  const component = await mount('components/compare/NonCurrentDataPanel/Runs')
  const marks = marksOf(component, 'Go to a group or a day of runs')
  await expect(marks.nth(0)).toHaveAccessibleName(
    /^Always shown, .+ · 1 run dispatched$/,
  )
  // The runs are of one day or two, by the time of the test
  const countOlder = async () => {
    const names = await marks.evaluateAll((elements) =>
      elements.map((element) => element.getAttribute('aria-label') ?? ''),
    )
    return names
      .map((name) => /^Non-current, .+ · (\d+) runs? dispatched$/.exec(name))
      .reduce((sum, match) => sum + Number(match?.[1] ?? 0), 0)
  }
  await expect.poll(countOlder).toBe(30)

  await marks.nth(1).click()
  await expectAtTop(component.locator('[data-index="2"]'))

  // The marks follow the search
  await component.getByRole('searchbox').fill('Upper')
  await expect.poll(countOlder).toBe(15)
  await component.getByRole('searchbox').fill('Middle')
  await expect(marks).toHaveCount(0)
  await expect(component.locator('[data-name="ui-virtual-list"]')).toHaveCSS(
    'padding-left',
    '0px',
  )
})

const statusTable = 'systemmonitor/ImportExportStatusComponent/Table'
const statusMarks = 'Go to a letter, a type or a failed feed'

test('import and export status: marks types, letters and failed feeds', async ({
  mount,
}) => {
  const component = await mount(statusTable)
  const marks = marksOf(component, statusMarks)
  await expect(marks).toHaveCount(3)
  await expect(marks.nth(0)).toHaveAccessibleName(
    'Import · 1 with failed files, 30 feeds',
  )
  await expect(marks.nth(1)).toHaveAccessibleName(
    'Rainfall 17 · 1 with failed files',
  )
  await expect(marks.nth(2)).toHaveAccessibleName('Export · 15 feeds')

  const headerHeight = await headerHeightOf(component)
  await marks.nth(1).click()
  await expectAtTop(component.locator('tr[data-index="17"]'), headerHeight)
  await expect(marks.nth(1)).toHaveAttribute('aria-current', 'true')

  // Sorted by name: the letters
  await component.getByRole('button', { name: 'Source' }).click()
  await expect(marks).toHaveCount(6)
  await expect(marks.nth(0)).toHaveAccessibleName('A · 9 feeds')
  await expect(marks.nth(1)).toHaveAccessibleName('B · 9 feeds')
  // The table puts digits after the letters
  await expect(marks.nth(5)).toHaveAccessibleName('0-9 · 9 feeds')
  await marks.nth(1).click()
  await expectAtTop(component.locator('tr[data-index="9"]'), headerHeight)
  await expect(component.locator('tr[data-index="9"]')).toContainText('Bridge')
})

test('import and export status: one failed feed has a mark in any order', async ({
  mount,
}) => {
  const component = await mount(statusTable)
  const marks = marksOf(component, statusMarks)
  for (const column of [
    'Last successful time',
    'Files successful',
    'Failed files',
  ]) {
    await component.getByRole('button', { name: column, exact: true }).click()
    await expect(marks).toHaveCount(1)
    await expect(marks).toHaveAccessibleName(
      'Rainfall 17 · 1 with failed files',
    )
  }
})

test('import and export status: a table that fits has no marks', async ({
  mount,
}) => {
  const component = await mount(statusTable, { count: 4 })
  await expect(component.getByText('Bridge 1', { exact: true })).toHaveCount(2)
  await expect(marksOf(component, statusMarks)).toHaveCount(0)
  await expect(component.locator('.ui-table__gutter')).toHaveCount(0)
})

test('messages of a task run: marks errors and warnings', async ({ mount }) => {
  const component = await mount('components/logdisplay/LogTable/Run')
  const marks = marksOf(component, 'Messages of this task run')
  await expect(marks).toHaveCount(3)
  await expect(marks.nth(0)).toHaveAccessibleName(
    /^Wed,? 14 Jan · 2 errors, 1 warning, 50 messages$/,
  )
  await expect(marks.nth(1)).toHaveAccessibleName(/11:54 · 1 warning$/)
  await expect(marks.nth(2)).toHaveAccessibleName(/11:35 · 2 errors$/)

  await marks.nth(2).click()
  const error = component.locator('tr', { hasText: 'Message 26' })
  await expectAtTop(error, await headerHeightOf(component))

  // The marks follow the order of the table: now the errors come first
  await component.getByRole('button', { name: 'Time' }).click()
  await expect(marks.nth(1)).toHaveAccessibleName(/2 errors$/)
})

test('messages of a task run: a few have no marks', async ({ mount }) => {
  const component = await mount('components/logdisplay/LogTable/Run', {
    count: 8,
  })
  await expect(component.getByText('Message 07')).toBeVisible()
  await expect(marksOf(component, 'Messages of this task run')).toHaveCount(0)
  await expect(component.locator('.ui-table__gutter')).toHaveCount(0)
})

/** The log display with the messages of its first run open */
async function openRun(component: Locator) {
  await component.getByRole('button', { name: 'Import' }).first().click()
  const marks = marksOf(component, 'Messages of this task run')
  await expect(marks).toHaveCount(2)
  return {
    marks,
    outer: component.locator('[data-name="ui-virtual-list"]'),
    inner: component.locator('.ui-table__viewport'),
  }
}
const longRun = 'components/logdisplay/LogDayMarks/LongRun'
const topOf = (scroller: Locator) => scroller.evaluate((el) => el.scrollTop)

test('messages of a task run: the wheel over the marks scrolls one list', async ({
  mount,
  page,
}) => {
  const component = await mount(longRun)
  const { marks, outer, inner } = await openRun(component)
  await marks.first().hover()
  await page.mouse.wheel(0, 120)
  await expect.poll(() => topOf(inner)).toBe(120)
  // The browser scrolls the outer list a few frames later
  await page.waitForTimeout(500)
  expect(await topOf(outer)).toBe(0)

  // At its end the list around it goes on
  await inner.evaluate((el) => el.scrollTo({ top: el.scrollHeight }))
  await page.mouse.wheel(0, 120)
  await expect.poll(() => topOf(outer)).toBeGreaterThan(0)
})

test('a jump in the logs points out its own row, not one of a table', async ({
  mount,
}) => {
  const component = await mount(longRun)
  const { outer, inner } = await openRun(component)
  // The day after the run is row 2, as is the third message of the run
  await expect(inner.locator('[data-index="2"]')).toBeVisible()
  await marksOf(component, 'Days and messages')
    .and(component.getByRole('button', { name: /13 Jan/ }))
    .click()
  const isPointedOut = (row: Locator) =>
    row.evaluate((el) => el.getAnimations().length > 0)
  const day = outer.locator('> * > [data-index="2"]')
  await expect.poll(() => isPointedOut(day)).toBe(true)
  await expect(day).toContainText('13 Jan 2026')
  expect(await isPointedOut(inner.locator('[data-index="2"]'))).toBe(false)
})
