import {
  test,
  expect as baseExpect,
  type Page,
  type Route,
  type Locator,
} from '@playwright/test'
import { expectNoViolations } from './axe'

/** Retries, as the time marker plugin draws new nodes when the plot changes */
async function boxOf(locator: Locator) {
  let box: Awaited<ReturnType<Locator['boundingBox']>> = null
  await expect
    .poll(async () => (box = await locator.boundingBox()))
    .not.toBeNull()
  return box!
}

const story = 'timeseries/TimeSeriesWindow/RunWindow'
// The window loads its charts and its data after it is mounted, which can
// take longer than the default when the machine is busy
const expect = baseExpect.configure({ timeout: 15_000 })
const shots = process.env.RUN_LINE_SHOTS
const HOUR = 3_600_000

// The time of the page, so that the dates do not depend on the day of the run
const NOW = Date.parse('2026-12-27T12:10:00Z')

// Like the story: T0 is the whole hour 18 hours ago
const t0 = () => Math.floor(NOW / HOUR) * HOUR - 18 * HOUR

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW })
})

function piDate(time: number) {
  const iso = new Date(time).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) }
}

function timeSeries(url: URL, forecastT0 = t0()) {
  const series = url.searchParams.get('series')
  // The second run of the story has no series
  if (series === 'second') return { version: '1.34', timeSeries: [] }
  const withRuns = url.searchParams.get('runs') === 'true'
  const start = series === 'forecast' ? t0() : t0() - 48 * HOUR
  const hours = series === 'observed' ? 66 : 49
  const events = Array.from({ length: hours }, (_, hour) => ({
    ...piDate(start + hour * HOUR),
    value: (Math.sin(hour / 2) + (series === 'observed' ? 0.6 : 0.5)).toFixed(
      2,
    ),
    flag: '0',
  }))
  return {
    version: '1.34',
    timeZone: '0.0',
    timeSeries: [
      {
        header: {
          type: 'instantaneous',
          moduleInstanceId: `Coastal_${series}`,
          locationId: 'harbour-north',
          parameterId: 'H',
          timeStep: { unit: 'hour' },
          startDate: piDate(start),
          endDate: piDate(start + (hours - 1) * HOUR),
          // Also on the hindcast, and without runs on all series: the
          // forecast date alone does not make a run
          forecastDate:
            series === 'observed' && withRuns ? undefined : piDate(forecastT0),
          missVal: '-999.0',
          stationName: 'Harbour North',
          units: 'm',
        },
        events,
      },
    ],
  }
}

function taskRun(id: string, time0: number, status: string, current: boolean) {
  return {
    id,
    forecast: true,
    current,
    status,
    workflowId: 'coastal',
    time0: new Date(time0).toISOString(),
    dispatchTime: new Date(time0 + HOUR).toISOString(),
    completionTime: '',
    outputStartTime: '',
    outputEndTime: '',
    user: 'forecaster',
    description: '',
    fssId: 'fss-1',
    topologyAssociations: { layerIds: [] },
  }
}

interface MockOptions {
  /** Whether the shown run is the current one */
  current?: boolean
  /** A later run of the workflow is running */
  newerRun?: boolean
  /** The forecast date of the series, when it is not T0 of the story */
  forecastT0?: () => number
  /** The request for the task runs of the display fails */
  taskRunsFail?: boolean
  /** Answers the time series when it resolves */
  hold?: Promise<void>
}

async function mockWebService(page: Page, options: MockOptions = {}) {
  const requests: string[] = []
  await page.route('**/test-fews/**', async (route: Route) => {
    const url = new URL(route.request().url())
    requests.push(url.pathname.split('/').at(-1) + url.search)
    if (url.pathname.endsWith('/timeseries')) {
      await options.hold
      return route.fulfill({ json: timeSeries(url, options.forecastT0?.()) })
    }
    if (url.pathname.endsWith('/taskruns')) {
      const unfinished = url.searchParams.has('taskRunStatusIds')
      if (!unfinished && options.taskRunsFail) {
        return route.fulfill({ status: 500, body: 'Internal Server Error' })
      }
      const taskRuns = unfinished
        ? options.newerRun
          ? [taskRun('run-2', t0() + 12 * HOUR, 'running', false)]
          : []
        : [taskRun('run-1', t0(), 'approved', options.current ?? true)]
      return route.fulfill({ json: { taskRuns } })
    }
    if (url.pathname.endsWith('/workflows')) {
      return route.fulfill({
        json: { workflows: [{ id: 'coastal', name: 'Coastal model' }] },
      })
    }
    if (url.pathname.endsWith('/moduleruntimes')) {
      return route.fulfill({ json: { moduleRunTimes: [] } })
    }
    return route.fulfill({ json: {} })
  })
  return requests
}

const runLine = (page: Page) => page.getByTestId('run-line')

test('the window says which run the chart shows and marks T0', async ({
  mount,
  page,
}) => {
  const requests = await mockWebService(page)
  const component = await mount(story)
  const line = runLine(page)
  await expect(line.getByTestId('run-line-entry')).toHaveText(
    /^Coastal model\s*·\s*T0 \d\d \w+ \d{4}, \d\d:00 \S+\s*·\s*18 h old\s*·\s*Current$/,
  )
  // Below the toolbar, above the chart, as wide as the window
  const toolbar = (await component
    .locator('[data-name="ui-toolbar"]')
    .boundingBox())!
  const lineBox = (await line.boundingBox())!
  const chart = (await component.locator('.chart-v5').boundingBox())!
  expect(lineBox.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height - 1)
  expect(chart.y).toBeGreaterThanOrEqual(lineBox.y + lineBox.height - 1)
  expect(lineBox.width).toBeCloseTo(toolbar.width, 0)

  const plotSvg = component.locator('.chart-container > svg')
  const mark = plotSvg.locator('[data-time-marker]')
  await expect(mark).toHaveCount(1)
  await expect(plotSvg.locator('[data-time-marker-label]')).toHaveText('T0')
  // T0 is the middle of the period of the display
  const plot = (await plotSvg.boundingBox())!
  const x = (await boxOf(mark.locator('line'))).x
  expect(x).toBeGreaterThan(plot.x + plot.width * 0.4)
  expect(x).toBeLessThan(plot.x + plot.width * 0.65)

  // One request for the task runs of the display, none for a newer run:
  // this page has no task overview panel
  const taskRunRequests = requests.filter((r) => r.startsWith('taskruns'))
  expect(taskRunRequests).toHaveLength(1)
  expect(taskRunRequests[0]).toContain('taskRunIds=run-1')
  await expect(line.getByRole('button')).toHaveCount(0)
  if (shots) await component.screenshot({ path: `${shots}/window.png` })
})

test('the legend tooltip has the run text of the window, not the backend text', async ({
  mount,
  page,
}) => {
  await mockWebService(page)
  const component = await mount(story)
  await expect(runLine(page).getByTestId('run-line-entry')).toBeVisible()
  await component
    .locator('.chart-legend')
    .getByRole('button', { name: /Forecast/ })
    .first()
    .hover()
  const tooltip = page.getByRole('tooltip')
  await expect(tooltip).toHaveText(
    /\[1\] Coastal model · T0 \d\d \w+ \d{4}, \d\d:00 \S+ · Current$/,
  )
  await expect(tooltip).not.toContainText('2000')
})

test('a non-current run is named so in the window', async ({ mount, page }) => {
  await mockWebService(page, { current: false })
  await mount(story)
  await expect(runLine(page).getByTestId('run-line-status')).toHaveText(
    'Non-current',
  )
})

test('follows the task run of the display, not what the client had', async ({
  mount,
  page,
}) => {
  // The client has the run as current; since then it was superseded
  const requests = await mockWebService(page, { current: false })
  await mount(story, { storedTaskRun: true })
  await expect(runLine(page).getByTestId('run-line-status')).toHaveText(
    'Non-current',
  )
  const taskRunRequests = requests.filter((r) => r.startsWith('taskruns'))
  expect(taskRunRequests).toHaveLength(1)
  expect(taskRunRequests[0]).toContain('taskRunIds=run-1')
})

test('says no status when the task runs of the display cannot be read', async ({
  mount,
  page,
}) => {
  // The client has the run as current, and the web service does not say
  // whether it still is
  const requests = await mockWebService(page, { taskRunsFail: true })
  const component = await mount(story, { storedTaskRun: true })
  const entry = runLine(page).getByTestId('run-line-entry')
  // Name and T0 of the run the client has
  await expect(entry).toHaveText(
    /^Coastal model\s*·\s*T0 \d\d \w+ \d{4}, \d\d:00 \S+\s*·\s*18 h old$/,
  )
  await expect(
    component.locator('.chart-container > svg [data-time-marker]'),
  ).toHaveCount(1)
  await expect
    .poll(() => requests.filter((r) => r.startsWith('taskruns')).length)
    .toBeGreaterThan(0)
  await expect(runLine(page).getByTestId('run-line-status')).toHaveCount(0)
  await expect(runLine(page)).not.toContainText('Current')
})

test('series of a newer run than the display names: only what they say', async ({
  mount,
  page,
}) => {
  // The display names run-1; its requests follow the current run, and that
  // is a later one by now
  await mockWebService(page, { forecastT0: () => t0() + 6 * HOUR })
  const component = await mount(story)
  await expect(
    component.locator('.chart-container svg path[data-mark="line"]').first(),
  ).toBeVisible()
  // Module and forecast date of the series: not the workflow, not a status
  const entry = runLine(page).getByTestId('run-line-entry')
  await expect(entry).toContainText('Coastal_forecast')
  await expect(entry).toContainText('12 h old')
  await expect(entry).not.toContainText('Coastal model')
  await expect(runLine(page)).not.toContainText('Current')
  await expect(
    component.locator('.chart-container > svg [data-time-marker]'),
  ).toHaveCount(1)
  await expect(component).not.toContainText('18 h old')
})

test('requests that name the task run: the run of the display is certain', async ({
  mount,
  page,
}) => {
  await mockWebService(page, { forecastT0: () => t0() + 6 * HOUR })
  const component = await mount(story, { pinned: true })
  await expect(
    component.locator('.chart-container svg path[data-mark="line"]').first(),
  ).toBeVisible()
  await expect(runLine(page).getByTestId('run-line-entry')).toHaveText(
    /^Coastal model.*18 h old\s*·\s*Current$/,
  )
  await expect(
    component.locator('.chart-container > svg [data-time-marker]'),
  ).toHaveCount(1)
})

test('the only run in the line keeps its index when the display has more', async ({
  mount,
  page,
}) => {
  // The display has series of [1] and [2]; those of [2] have no data
  await mockWebService(page)
  const component = await mount(story, { secondRun: true })
  const entry = runLine(page).getByTestId('run-line-entry')
  await expect(entry).toHaveCount(1)
  await expect(entry).toHaveText(/^\s*\[1\]\s*Coastal model.*18 h old/)
  await expect(
    component.locator('.chart-container > svg [data-time-marker-label]'),
  ).toHaveText('T0 [1]')
})

test('a run without task run has the module as name and no status', async ({
  mount,
  page,
}) => {
  const requests = await mockWebService(page)
  const component = await mount(story, { taskRuns: false })
  await expect(runLine(page).getByTestId('run-line-entry')).toHaveText(
    /^Coastal_forecast, Coastal_hindcast\s*·\s*T0 .*·\s*18 h old$/,
  )
  await expect(
    component.locator('.chart-container > svg [data-time-marker]'),
  ).toHaveCount(1)
  expect(requests.filter((r) => r.startsWith('taskruns'))).toEqual([])
})

test('the table says the run of the series of the table', async ({
  mount,
  page,
}) => {
  // The chart was loaded with one run; when the table is opened the web
  // service has the next one
  let forecastT0 = t0()
  await mockWebService(page, { forecastT0: () => forecastT0 })
  const component = await mount(story, { taskRuns: false })
  const age = runLine(page).getByTestId('run-line-age')
  await expect(age).toHaveText('18 h old')

  forecastT0 = t0() + 6 * HOUR
  await component.getByRole('radio', { name: 'Table' }).click()
  await expect(component.getByRole('table')).toBeVisible()
  await expect(age).toHaveText('12 h old')
})

test('the table has the same line; the information panel has none', async ({
  mount,
  page,
}) => {
  await mockWebService(page)
  const component = await mount(story, { startPanel: 'timeSeriesTable' })
  await expect(runLine(page).getByTestId('run-line-entry')).toContainText(
    '18 h old',
  )
  await expect(component.getByRole('table')).toBeVisible()
  const line = (await runLine(page).boundingBox())!
  const table = (await component.getByRole('table').boundingBox())!
  expect(table.y).toBeGreaterThanOrEqual(line.y + line.height - 1)
  if (shots) await component.screenshot({ path: `${shots}/window-table.png` })

  await component.getByRole('radio', { name: 'Information' }).click()
  await expect(component.getByText('Location information')).toBeVisible()
  await expect(runLine(page)).toHaveCount(0)
})

test('a display without runs has no line and no mark', async ({
  mount,
  page,
}) => {
  const requests = await mockWebService(page)
  const component = await mount(story, { runs: false })
  await expect(
    component.locator('.chart-container svg path[data-mark="line"]').first(),
  ).toBeVisible()
  await expect(runLine(page)).toHaveCount(0)
  await expect(
    component.locator('.chart-container > svg [data-time-marker]'),
  ).toHaveCount(0)
  expect(requests.filter((r) => r.startsWith('taskruns'))).toEqual([])
})

test('the line is there while the series load, so the chart does not move', async ({
  mount,
  page,
}) => {
  let release!: () => void
  const hold = new Promise<void>((resolve) => (release = resolve))
  await mockWebService(page, { hold })
  // The run is only known from its series
  const component = await mount(story, { taskRuns: false })
  const line = runLine(page)
  await expect(line).toHaveAttribute('aria-busy', 'true')
  const chart = component.locator('.chart-v5')
  await expect(chart).toBeVisible()
  const before = (await chart.boundingBox())!
  const lineBefore = (await line.boundingBox())!

  release()
  await expect(line.getByTestId('run-line-entry')).toBeVisible()
  await expect(line).toHaveAttribute('aria-busy', 'false')
  const after = (await chart.boundingBox())!
  expect(after.y).toBe(before.y)
  expect(after.height).toBe(before.height)
  expect((await line.boundingBox())!.height).toBe(lineBefore.height)
})

test('a run that the display names is in the line before its series', async ({
  mount,
  page,
}) => {
  let release!: () => void
  const hold = new Promise<void>((resolve) => (release = resolve))
  await mockWebService(page, { hold })
  // Its requests name the task run, so they cannot give another run
  const component = await mount(story, { pinned: true })
  const line = runLine(page)
  await expect(line.getByTestId('run-line-entry')).toContainText('18 h old')
  const chart = component.locator('.chart-v5')
  const before = (await chart.boundingBox())!
  release()
  await expect(
    component.locator('.chart-container > svg [data-time-marker]'),
  ).toHaveCount(1)
  expect((await chart.boundingBox())!.y).toBe(before.y)
})

test('a newer run in progress opens the task overview', async ({
  mount,
  page,
}) => {
  const requests = await mockWebService(page, { newerRun: true })
  const component = await mount(story, { taskOverview: true })
  const newer = runLine(page).getByRole('button', {
    name: 'Newer run in progress',
  })
  await expect(newer).toBeVisible()
  await expect(newer).toHaveAttribute(
    'title',
    /Coastal model, T0 .*task overview/,
  )
  await newer.click()
  await expect(component.getByTestId('opened')).toHaveText('1')
  // One request, for the unfinished forecast runs
  expect(requests.filter((r) => r.includes('taskRunStatusIds')).length).toBe(1)
  if (shots) await component.screenshot({ path: `${shots}/window-newer.png` })
})

test('no newer run: no link', async ({ mount, page }) => {
  await mockWebService(page)
  await mount(story, { taskOverview: true })
  await expect(runLine(page).getByTestId('run-line-entry')).toBeVisible()
  await expect(runLine(page).getByRole('button')).toHaveCount(0)
})

test('several plots have one line, also when one of them cannot be drawn', async ({
  mount,
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await mockWebService(page)
  const component = await mount(story, { failingChart: true })
  await expect(
    component.getByText('values that are words, not numbers'),
  ).toHaveCount(1)
  await expect(component.locator('.chart-v5')).toHaveCount(2)
  await expect(runLine(page)).toHaveCount(1)
  await expect(runLine(page).getByTestId('run-line-entry')).toContainText(
    'Coastal model',
  )
  // T0 is marked in the chart that is drawn, not over the message
  await expect(
    component.locator('.chart-container > svg [data-time-marker]'),
  ).toHaveCount(1)
  const mark = await boxOf(
    component.locator('.chart-container > svg [data-time-marker]'),
  )
  const message = (await component
    .getByText('values that are words, not numbers')
    .boundingBox())!
  expect(mark.y).toBeGreaterThanOrEqual(message.y + message.height)
  const label = await boxOf(
    component.locator('.chart-container > svg [data-time-marker-label]'),
  )
  expect(label.y).toBeGreaterThanOrEqual(message.y + message.height)
  expect(errors).toEqual([])
  if (shots) await component.screenshot({ path: `${shots}/window-error.png` })
})

test('a narrow window keeps the age in the line', async ({ mount, page }) => {
  await mockWebService(page, { newerRun: true })
  await mount(story, { width: '340px', taskOverview: true })
  const line = runLine(page)
  const age = line.getByTestId('run-line-age')
  await expect(age).toHaveText('18 h old')
  const lineBox = (await line.boundingBox())!
  const ageBox = (await age.boundingBox())!
  expect(ageBox.x + ageBox.width).toBeLessThanOrEqual(lineBox.x + lineBox.width)
  if (shots) await page.screenshot({ path: `${shots}/window-narrow.png` })
})

for (const theme of ['light', 'dark']) {
  for (const density of ['compact', 'touch']) {
    test(`has no accessibility violations, ${theme} ${density}`, async ({
      mount,
      page,
    }) => {
      await mockWebService(page, { newerRun: true })
      const component = await mount(story, {
        theme,
        density,
        taskOverview: true,
      })
      await expect(runLine(page).getByTestId('run-line-entry')).toBeVisible()
      await expectNoViolations(page, '[data-testid="run-line"]')
      if (shots) {
        await component.screenshot({
          path: `${shots}/window-${theme}-${density}.png`,
        })
      }
    })
  }
}
