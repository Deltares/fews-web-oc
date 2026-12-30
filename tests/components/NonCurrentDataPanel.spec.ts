import { expect, test, type Locator, type Page } from '@playwright/test'
import { rgb } from 'd3'

import { contrastRatio } from '../../src/services/useBranding/palette'

const story = 'components/compare/NonCurrentDataPanel/Picked'

function taskRun(id: string, description: string, current: boolean) {
  return {
    id,
    forecast: true,
    current,
    status: 'completed fully successful',
    workflowId: 'wf-forecast',
    time0: '2026-01-01T06:00:00Z',
    dispatchTime: '2026-01-01T06:05:00Z',
    completionTime: '2026-01-01T06:15:00Z',
    outputStartTime: '2026-01-01T00:00:00Z',
    outputEndTime: '2026-01-03T00:00:00Z',
    user: 'alice',
    description,
    fssId: 'fss-1',
  }
}

/** What FEWS has in the period of the list, and whether it can be asked */
async function mockWebService(page: Page, taskRuns: object[]) {
  const fews = { isDown: false }
  await page.route('**/test-fews/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/taskruns')) {
      if (fews.isDown) return route.fulfill({ status: 500, body: 'Error' })
      return route.fulfill({ json: { taskRuns } })
    }
    if (path.endsWith('/workflows')) {
      const workflows = [{ id: 'wf-forecast', name: 'Forecast workflow' }]
      return route.fulfill({ json: { workflows } })
    }
    if (path.endsWith('/moduleruntimes')) {
      return route.fulfill({ json: { moduleRunTimes: [] } })
    }
    return route.fulfill({ json: { whatIfTemplates: [] } })
  })
  return fews
}

test('a picked run outside the period can still be removed', async ({
  mount,
  page,
}) => {
  await mockWebService(page, [taskRun('current', 'Latest forecast', true)])
  const component = await mount(story)
  await expect(component.getByText('Latest forecast').first()).toBeVisible()
  await expect(component.getByText('Picked earlier').first()).toBeVisible()

  const box = component.getByRole('checkbox', {
    checked: true,
    disabled: false,
  })
  await box.click()
  await expect(component.getByRole('status').last()).toHaveText('none')
  await expect(component.getByText('Picked earlier')).toHaveCount(0)
})

test('a picked run that became current can still be removed', async ({
  mount,
  page,
}) => {
  await mockWebService(page, [taskRun('picked', 'Picked earlier', true)])
  const component = await mount(story)
  // The panel renews the copy, so the pick says that it is current
  const card = component.locator('[data-task-run-id="picked"]')
  await expect(card.getByText('Current', { exact: true })).toBeVisible()

  const box = component.getByRole('checkbox', { name: 'Visualize in charts' })
  await expect(box).toBeChecked()
  await box.click()
  await expect(component.getByRole('status').last()).toHaveText('none')
  // Still shown, as the current run, and nothing to remove
  await expect(card).toBeVisible()
  await expect(
    component.getByRole('heading', { name: 'Always shown' }),
  ).toBeVisible()
  await expect(box).toHaveCount(0)
})

test('says that a refresh failed, and keeps the list', async ({
  mount,
  page,
}) => {
  const fews = await mockWebService(page, [
    taskRun('current', 'Latest forecast', true),
  ])
  const component = await mount(story)
  await expect(component.getByText('Latest forecast').first()).toBeVisible()
  await expect(component.getByText(/^Last updated: /)).toBeVisible()

  const refresh = component.getByRole('button', { name: 'Refresh forecasts' })
  fews.isDown = true
  await refresh.click()
  await expect(
    component.getByText(/^Refresh failed · Last updated: /),
  ).toBeVisible()
  await expect(component.getByText('Latest forecast').first()).toBeVisible()

  fews.isDown = false
  await refresh.click()
  await expect(component.getByText(/^Last updated: /)).toBeVisible()
  await expect(component.getByText('Refresh failed')).toHaveCount(0)
})

const runs = 'components/compare/NonCurrentDataPanel/Runs'
const HOUR = 3_600_000

/** A run that started `age` hours ago */
function aged(id: string, age: number, current = false, description = id) {
  const t0 = new Date(Math.floor(Date.now() / HOUR - age) * HOUR)
  const at = (hours: number) =>
    new Date(t0.getTime() + hours * HOUR).toISOString()
  return {
    ...taskRun(id, description, current),
    time0: at(0),
    dispatchTime: at(0.1),
    completionTime: at(0.3),
    outputStartTime: at(-24),
    outputEndTime: at(48),
  }
}

/** The copy that was picked of a run of the list, or of one before it */
function picked(run: ReturnType<typeof aged>) {
  return {
    taskRunId: run.id,
    description: run.description,
    isCurrent: run.current,
    timeZeroTimestamp: Date.parse(run.time0),
    dispatchTimestamp: Date.parse(run.dispatchTime),
    outputStartTimestamp: Date.parse(run.outputStartTime),
    outputEndTimestamp: Date.parse(run.outputEndTime),
  }
}

const now = aged('now', 2, true, 'Latest')
const older = aged('older', 14, false, 'Yesterday evening')
const oldest = aged('oldest', 20, false, 'Yesterday noon')
const lastWeek = aged('last-week', 150, false, 'Last week')

const onMapName = /^Show on map: /

/** The button of a row that puts its run on the map */
function mapButton(component: Locator, description: string) {
  return component.getByRole('button', {
    name: new RegExp(`${onMapName.source}.*${description}`),
  })
}

/** The list of the last day, or of a longer period with the older runs */
async function mockPeriods(
  page: Page,
  lastDay: object[],
  longer: object[] = lastDay,
) {
  await mockWebService(page, [])
  await page.route('**/test-fews/**/taskruns*', (route) => {
    const start = new URL(route.request().url()).searchParams.get(
      'startDispatchTime',
    )
    const isDay = !!start && Date.now() - Date.parse(start) < 48 * HOUR
    return route.fulfill({ json: { taskRuns: isDay ? lastDay : longer } })
  })
}

test('shows the current run as a mark and the picks on top', async ({
  mount,
  page,
}) => {
  await mockPeriods(page, [now, older, oldest])
  const component = await mount(runs, {
    picked: [picked(older), picked(lastWeek)],
    numbers: [
      ['now', 1],
      ['older', 2],
      ['last-week', 3],
    ],
  })
  const cards = component.locator('[data-task-run-id]')
  await expect(cards).toHaveCount(4)
  await expect(component.getByRole('heading')).toHaveText([
    'Always shown',
    'Picked',
  ])
  await expect(component.getByTestId('run-mark')).toHaveText([
    '[1]',
    '[2]',
    '[3]',
  ])
  // The line of each run as in the charts
  const lines = component.getByTestId('run-mark').locator('line')
  await expect(lines.nth(0)).not.toHaveAttribute('stroke-dasharray')
  await expect(lines.nth(1)).toHaveAttribute('stroke-dasharray', '9 4')
  await expect(lines.nth(2)).toHaveAttribute('stroke-dasharray', '4 3')
  await expect(cards.nth(0).getByRole('checkbox')).toHaveCount(0)
  await expect(cards.nth(2)).toContainText('outside this period')
  await expect(component.getByText('2 picked')).toBeVisible()
  // No map, no choice for it
  await expect(component.getByRole('button', { name: onMapName })).toHaveCount(
    0,
  )

  // Every checkbox has a name of its own
  for (const name of ['Yesterday evening', 'Last week', 'Yesterday noon']) {
    await expect(
      component.getByRole('checkbox', {
        name: new RegExp(
          `^Visualize in charts: Forecast workflow, T0 .*${name}`,
        ),
      }),
    ).toHaveCount(1)
  }
  // The dates of the thin bar, on hover and for a screen reader
  const dates = /^Hindcast from .*, T0 .*, forecast to /
  await expect(cards.nth(1).getByTitle(dates)).toHaveText(dates)

  await component.getByRole('button', { name: 'Clear picked runs' }).click()
  await expect(component.getByText('2 picked')).toHaveCount(0)
  await expect(cards).toHaveCount(3)
})

test('shows the color of a run on the dark and on the light theme', async ({
  mount,
  page,
}) => {
  await mockPeriods(page, [now, older, oldest])
  await page.emulateMedia({ colorScheme: 'dark' })
  const indigo = '#1a1a5e'
  const yellow = '#fff59d'
  const component = await mount(runs, {
    map: true,
    picked: [picked(older), picked(oldest)],
    colors: [yellow, indigo],
  })
  const card = (id: string) => component.locator(`[data-task-run-id="${id}"]`)
  const toHex = (value: string) => rgb(value).formatHex()
  async function getColors(id: string) {
    const line = await card(id)
      .getByTestId('run-mark')
      .locator('line')
      .evaluate((element) => getComputedStyle(element).stroke)
    const box = await card(id)
      .getByRole('checkbox')
      .evaluate((element) => {
        const tick = element.firstElementChild ?? element
        const { backgroundColor } = getComputedStyle(element)
        return { backgroundColor, color: getComputedStyle(tick).color }
      })
    const surface = await component.evaluate((element) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--ui-surface)'
      element.append(probe)
      const { color } = getComputedStyle(probe)
      probe.remove()
      return color
    })
    return {
      line: toHex(line),
      box: toHex(box.backgroundColor),
      tick: toHex(box.color),
      surface: toHex(surface),
    }
  }
  const getLine = async (id: string) => (await getColors(id)).line
  /** The line, the box in the same color and the tick on it are visible */
  async function expectVisible(id: string) {
    // The box changes its color gradually
    await expect
      .poll(async () => (await getColors(id)).box)
      .toBe(await getLine(id))
    const { line, box, tick, surface } = await getColors(id)
    expect(contrastRatio(line, surface)).toBeGreaterThanOrEqual(3)
    expect(contrastRatio(tick, box)).toBeGreaterThanOrEqual(3)
  }

  await expect(card('oldest').getByRole('checkbox')).toBeVisible()
  await expect.poll(() => getLine('older')).not.toBe(indigo)
  await expectVisible('older')
  // A color that is visible as it is stays the same
  expect(await getLine('oldest')).toBe(yellow)
  await expectVisible('oldest')
  // The map has the same line
  await mapButton(component, 'Yesterday evening').click()
  const onMap = component
    .getByRole('button', { name: 'Select task run' })
    .getByTestId('run-mark')
    .locator('line')
  await expect(onMap).toHaveCSS(
    'stroke',
    rgb(await getLine('older')).formatRgb(),
  )

  await page.emulateMedia({ colorScheme: 'light' })
  await expect.poll(() => getLine('older')).toBe(indigo)
  await expectVisible('older')
  await expect.poll(() => getLine('oldest')).not.toBe(yellow)
  await expectVisible('oldest')
})

test('shows the color of a run on a map that is not in the theme of the page', async ({
  mount,
  page,
}) => {
  await mockPeriods(page, [now, older])
  await page.emulateMedia({ colorScheme: 'light' })
  const component = await mount(runs, {
    map: true,
    mapTheme: 'light',
    picked: [picked(older)],
    colors: ['#1a1a5e'],
  })
  await mapButton(component, 'Yesterday evening').click()
  const control = component.getByRole('button', { name: 'Select task run' })
  const getContrast = () =>
    control
      .getByTestId('run-mark')
      .locator('line')
      .evaluate((line) => {
        const probe = document.createElement('span')
        probe.style.color = 'var(--ui-surface)'
        line.closest('button')!.append(probe)
        const surface = getComputedStyle(probe).color
        probe.remove()
        return [getComputedStyle(line).stroke, surface]
      })
      .then(([line, surface]) =>
        contrastRatio(rgb(line).formatHex(), rgb(surface).formatHex()),
      )
  await expect.poll(getContrast).toBeGreaterThan(10)

  // Another base map, or one of which the style is loaded later
  await component.getByRole('button', { name: 'Other base map' }).click()
  await expect(
    component.locator('[data-name="ui-theme-provider"]'),
  ).toHaveAttribute('data-theme', 'dark')
  await expect.poll(getContrast).toBeGreaterThanOrEqual(3)
  // That of the page is as it was
  const line = component.locator('[data-task-run-id="older"] line').first()
  await expect(line).toHaveCSS('stroke', 'rgb(26, 26, 94)')
})

test('chooses which picked run is on the map, the same list as the map', async ({
  mount,
  page,
}) => {
  await mockPeriods(page, [now, older, oldest])
  const component = await mount(runs, { map: true })
  const map = component.getByTestId('map-run')
  const onMap = (name: string) => mapButton(component, name)
  await expect(component.getByRole('button', { name: onMapName })).toHaveCount(
    0,
  )

  await component.getByRole('checkbox', { name: /Yesterday noon/ }).click()
  await expect(map).toHaveText('oldest')
  await component.getByRole('checkbox', { name: /Yesterday evening/ }).click()
  // One name; whether the run is on the map is the pressed state
  await expect(onMap('Yesterday noon')).toHaveAccessibleName(
    /^Show on map: Forecast workflow, T0 /,
  )
  await expect(onMap('Yesterday noon')).toHaveAttribute('aria-pressed', 'true')
  await expect(onMap('Yesterday evening')).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await onMap('Yesterday evening').click()
  await expect(map).toHaveText('older')
  // The arrow keys work from this button too
  await onMap('Yesterday evening').press('ArrowDown')
  await expect(
    component.getByRole('checkbox', { name: /Yesterday noon/ }),
  ).toBeFocused()

  await onMap('Latest').click()
  await expect(map).toHaveText('now')
  // Off and on again stays with the current run
  const toggle = component.getByRole('button', { name: 'Show task runs' })
  await toggle.click()
  await expect(map).toHaveText('current')
  await expect(onMap('Latest')).toHaveAttribute('aria-pressed', 'true')
  await toggle.click()
  await expect(map).toHaveText('now')

  await component.getByRole('button', { name: 'Select task run' }).click()
  const list = page.locator('.map-control-panel')
  await expect(list.getByRole('button')).toContainText([
    'Latest',
    'Yesterday evening',
    'Yesterday noon',
  ])
  await expect(list.getByText('Picked', { exact: true })).toBeVisible()
})

test('offers a longer period when there is no older run', async ({
  mount,
  page,
}) => {
  await mockPeriods(page, [now], [now, lastWeek])
  const component = await mount(runs)
  await expect(
    component.getByText('No older run in the last day'),
  ).toBeVisible()
  await component.getByRole('button', { name: 'Last week' }).press('Enter')
  await expect(component.getByText('No older run')).toHaveCount(0)
  // The button is gone, and the keyboard goes on from the older runs
  await expect(
    component.getByRole('button', { name: 'Non-current' }),
  ).toBeFocused()
  await expect(
    component.getByRole('combobox', { name: 'Period' }),
  ).toContainText('Last week')
})

test('searches a long list', async ({ mount, page }) => {
  const long = Array.from({ length: 12 }, (_, i) =>
    aged(`run-${i}`, 3 + i, false, i === 7 ? 'Storm test' : `Run ${i}`),
  )
  await mockPeriods(page, [now, ...long])
  const component = await mount(runs)
  const search = component.getByRole('searchbox', {
    name: 'Search non-current runs',
  })
  await search.fill('workflow storm')
  await expect(component.locator('[data-task-run-id]')).toHaveCount(2)
  await search.fill('nothing like this')
  await expect(
    component.getByText('No run matches “nothing like this”'),
  ).toBeVisible()
})

test('has a mark for each day of the older runs', async ({ mount, page }) => {
  // Two runs a day
  const long = Array.from({ length: 12 }, (_, i) =>
    aged(`run-${i}`, 3 + 12 * i),
  )
  await mockPeriods(page, [now, ...long])
  const component = await mount(runs)
  const marks = component
    .getByRole('navigation', { name: 'Go to a group or a day of runs' })
    .locator('[data-mark]')
  await expect(marks.first()).toHaveAccessibleName(
    /^Always shown, .* · 1 run dispatched$/,
  )
  const day = component.getByRole('button', {
    name: /^Non-current, \w+,? \d+ \w+( \d+)? · 2 runs dispatched$/,
  })
  expect(await day.count()).toBeGreaterThanOrEqual(3)
  // Out of view until the mark of the last whole day is pressed
  const run = component.locator('[data-task-run-id="run-9"]')
  await expect(run).not.toBeInViewport()
  await day.last().click()
  await expect(run).toBeInViewport()
})

test('has no search for a short list', async ({ mount, page }) => {
  await mockPeriods(page, [now, older])
  const component = await mount(runs)
  await expect(component.locator('[data-task-run-id="older"]')).toBeVisible()
  await expect(component.getByRole('searchbox')).toHaveCount(0)
})

test('moves through the list with the arrow keys', async ({ mount, page }) => {
  await mockPeriods(page, [now, older, oldest])
  const component = await mount(runs)
  const box = (name: string) =>
    component.getByRole('checkbox', { name: new RegExp(name) })
  const details = component.getByRole('button', { name: /^Details: .*Latest/ })
  await expect(box('Yesterday noon')).toBeVisible()

  // One tab stop: the first row with a control, not a heading
  await component.getByRole('combobox', { name: 'Period' }).focus()
  await page.keyboard.press('Tab')
  await expect(details).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(
    component.getByRole('button', { name: 'Non-current' }),
  ).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(box('Yesterday evening')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(box('Yesterday noon')).toBeFocused()

  // The focus goes along with the run that moves up
  await page.keyboard.press('Space')
  await expect(box('Yesterday noon')).toBeChecked()
  await expect(box('Yesterday noon')).toBeFocused()
})

test('keeps the run of the map when a newer one is current', async ({
  mount,
  page,
}) => {
  const lastDay: object[] = [now, older]
  await mockPeriods(page, lastDay)
  const component = await mount(runs, { map: true })
  const map = component.getByTestId('map-run')
  await component.getByRole('checkbox', { name: /Yesterday evening/ }).click()
  await mapButton(component, 'Latest').click()
  await expect(map).toHaveText('now')

  const newer = aged('newer', 1, true, 'Newer')
  lastDay.splice(0, 1, newer, { ...now, current: false })
  await component.getByRole('button', { name: 'Refresh forecasts' }).click()
  await expect(component.getByText('Newer').first()).toBeVisible()

  // Nothing moves on the map, and the run keeps its name
  await expect(map).toHaveText('now')
  const select = component.getByRole('button', { name: 'Select task run' })
  await expect(select).toContainText('Forecast workflow')
  await expect(select).toContainText('Latest')
  await expect(mapButton(component, 'Latest')).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  const toggle = component.getByRole('button', { name: 'Show task runs' })
  await toggle.click()
  await toggle.click()
  await expect(map).toHaveText('newer')
})

test('shows the run of the map that no other group holds', async ({
  mount,
  page,
}) => {
  const lastDay: object[] = [now, older, oldest]
  await mockPeriods(page, lastDay)
  const component = await mount(runs, { map: true })
  await component.getByRole('checkbox', { name: /Yesterday evening/ }).click()
  await mapButton(component, 'Latest').click()

  // Replaced, and outside the period of the list
  lastDay.splice(0, 1, aged('newer', 1, true, 'Newer'))
  await component.getByRole('button', { name: 'Refresh forecasts' }).click()
  await expect(component.getByText('Newer').first()).toBeVisible()

  const card = component.locator('[data-task-run-id="now"]')
  await expect(
    component.getByRole('button', { name: 'Non-current' }),
  ).toBeVisible()
  await expect(card).toContainText('outside this period')
  // By the time it was dispatched, among the runs of the list
  const ids = await component
    .locator('[data-task-run-id]')
    .evaluateAll((cards) => cards.map((el) => el.dataset.taskRunId))
  expect(ids).toEqual(['newer', 'older', 'now', 'oldest'])
  await expect(mapButton(component, 'Latest')).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await component.getByRole('button', { name: 'Select task run' }).click()
  const list = page.locator('.map-control-panel')
  await expect(list.locator('[data-name="ui-list-subheader"]')).toHaveText([
    'Current',
    'Picked',
    'Non-current',
  ])
  await expect(list.getByRole('button', { pressed: true })).toContainText(
    'Latest',
  )
})

test('takes a double click as one pick', async ({ mount, page }) => {
  await mockPeriods(page, [now, older, oldest])
  const component = await mount(runs)
  const card = (id: string) => component.locator(`[data-task-run-id="${id}"]`)

  // The second click comes where the first one was, after the rows have moved
  async function doubleClick(target: Locator) {
    await target.click()
    await expect(component.getByText('1 picked')).toBeVisible()
    await page.mouse.down({ clickCount: 2 })
    await page.mouse.up({ clickCount: 2 })
  }
  async function expectOnePick() {
    await expect(component.getByText('1 picked')).toBeVisible()
    await expect(
      component.getByRole('button', { name: 'Non-current' }),
    ).toHaveAttribute('aria-expanded', 'true')
    await expect(
      component.getByRole('checkbox', { checked: true }),
    ).toHaveCount(1)
  }
  // The row itself comes under the mouse again
  const first = component.getByRole('checkbox', { name: /Yesterday evening/ })
  await doubleClick(first)
  await expectOnePick()

  // What was above the last row comes under the mouse
  await component.getByRole('button', { name: 'Clear picked runs' }).click()
  await doubleClick(
    card('oldest').getByText('Forecast workflow'),
    card('oldest'),
  )
  await expectOnePick()
})

test('leaves out the output dates that a run does not have', async ({
  mount,
  page,
}) => {
  const { outputStartTime, outputEndTime, ...without } = aged(
    'without',
    14,
    false,
    'No output dates',
  )
  await mockPeriods(page, [now, without])
  const component = await mount(runs)
  const card = component.locator('[data-task-run-id="without"]')
  await expect(card.getByTitle(/^T0 /)).toHaveText(
    /^T0 [^a-z]*[A-Z][a-z]+, \d\d:\d\d$/,
  )
  await expect(card).not.toContainText('1970')
})

test('keeps names and rows as they are with a map', async ({ mount, page }) => {
  await mockPeriods(page, [now, older])
  const picks = [picked(older)]
  async function measure(map: boolean) {
    const component = await mount(runs, { map, picked: picks })
    const card = component.locator('[data-task-run-id="older"]')
    await expect(card.getByText('Yesterday evening').first()).toBeVisible()
    await expect(mapButton(component, 'Yesterday evening')).toHaveCount(
      map ? 1 : 0,
    )
    const name = await card.getByText('Forecast workflow').boundingBox()
    const row = await card.boundingBox()
    await component.unmount()
    return { width: name?.width, height: row?.height }
  }
  const without = await measure(false)
  expect(await measure(true)).toEqual(without)
})

test('fits the narrowest panel in German', async ({ mount, page }) => {
  await mockPeriods(page, [now, older])
  const component = await mount(runs, {
    locale: 'de',
    width: 280,
    map: true,
    picked: [picked(older), picked(lastWeek)],
  })
  await expect(component.getByText('2 ausgewählt')).toBeVisible()
  await expect(component.getByText(/^Zuletzt aktualisiert/)).toBeVisible()
  const content = component.locator('.non-current-data__content')
  expect((await content.boundingBox())?.width).toBeLessThanOrEqual(280)
})

test('tells apart checkboxes of runs that are alike', async ({
  mount,
  page,
}) => {
  const first = aged('first', 14, false, 'Twin')
  const later = new Date(Date.parse(first.dispatchTime) + 60_000)
  const second = { ...first, id: 'second', dispatchTime: later.toISOString() }
  await mockPeriods(page, [now, first, second])
  const component = await mount(runs)
  const boxes = component.getByRole('checkbox')
  await expect(boxes).toHaveCount(2)
  const names = await boxes.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute('aria-label')),
  )
  expect(new Set(names).size).toBe(2)
})
