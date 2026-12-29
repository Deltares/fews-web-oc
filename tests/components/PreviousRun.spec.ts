import {
  test,
  expect as baseExpect,
  type Page,
  type Route,
} from '@playwright/test'
import { expectNoViolations } from './axe'
import { getBarImages } from './barCharts'

const story = 'timeseries/PreviousRun/Window'
const shots = process.env.PREVIOUS_RUN_SHOTS
const HOUR = 3_600_000
const expect = baseExpect.configure({ timeout: 15_000 })

test.use({ timezoneId: 'UTC' })

/** T0 of the runs of the model, by the end of their id */
const T0: Record<string, number> = {
  new: Date.parse('2026-12-26T20:00:00Z'),
  now: Date.parse('2026-12-26T08:00:00Z'),
  before: Date.parse('2026-12-25T20:00:00Z'),
}
const START = Date.parse('2026-12-24T08:00:00Z')
const END = Date.parse('2027-01-04T08:00:00Z')

function piDate(time: number) {
  const iso = new Date(time).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) }
}

/** Rises to a peak at a time, and falls after it */
const peak = (max: number, time: string) => (now: number) =>
  Math.max(100, max - (2 * Math.abs(now - Date.parse(time))) / HOUR)

interface RunMock {
  values: (time: number) => number
  /** The last value; the end of the period without */
  end?: string
  unit?: string
  qualifiers?: string[]
}

interface MockOptions {
  /** The T0 in the headers of the current run, when that is another one */
  forecastT0?: (parameter: string) => number
  /** The current run of the display */
  current?: () => string
  runs?: Record<string, RunMock>
  taskRuns?: object[]
  ensemble?: boolean
  /** The second series is drawn as bars */
  bars?: boolean
  withoutFilterRuns?: boolean
  /** Called for each request before it is answered, to wait or to fail */
  onRequest?: (name: string, url: URL) => Promise<'fail' | void>
}

const defaultRuns: Record<string, RunMock> = {
  now: { values: peak(500, '2026-12-31T12:00:00Z') },
  before: { values: peak(420, '2027-01-02T12:00:00Z') },
  new: { values: peak(480, '2026-12-31T12:00:00Z') },
}

const taskRun = (id: string, options: object = {}) => ({
  id: `run-${id}`,
  forecast: true,
  current: id === 'now',
  status: 'approved',
  workflowId: 'coastal',
  time0: new Date(T0[id]).toISOString(),
  dispatchTime: new Date(T0[id] + HOUR).toISOString(),
  topologyAssociations: { layerIds: [] },
  ...options,
})

/** The display of a location, with the series of a run */
function actions(location: string, run: string, bars = false) {
  const items = [
    ['flow', 'Flow', '#0000ff'],
    ['level', 'Level', '#009900'],
  ].map(([parameter, name, color]) => ({
    request: `${location}.${parameter}.${run}`,
    legend: `${name} ${location} [1]`,
    color,
    type: 'line',
    lineStyle: bars && parameter === 'level' ? 'bar' : 'solid;thick',
    visibleInLegend: true,
    visibleInPlot: true,
    visibleInTable: true,
    locationId: location,
    parameterId: parameter,
    taskRunId: `run-${run}`,
    yAxis: { axisPosition: 'left', axisLabel: 'Flow (m3/s)' },
    thresholds:
      parameter === 'flow'
        ? [
            { value: 390, label: 'High', color: '#cc0000' },
            { value: 900, label: 'Extreme', color: '#880000' },
          ]
        : [],
  }))
  return {
    results: [
      {
        type: 'PI',
        requests: items.map(({ request }) => ({
          key: request,
          request: `rest/fewspiservice/v1/timeseries?timeSeriesIds=${request}&documentFormat=PI_JSON`,
        })),
        config: {
          timeSeriesDisplay: {
            plotId: 'station',
            title: `Station ${location}`,
            index: 0,
            forecastLegend: 'Coastal: [1] 2000-01-01 12:00 GMT Current',
            period: { startDate: piDate(START), endDate: piDate(END) },
            subplots: [{ items }],
          },
        },
      },
    ],
    taskRunIds: [`run-${run}`],
  }
}

function timeSeries(url: URL, options: MockOptions) {
  const [location, parameter, run] = url.searchParams
    .get('timeSeriesIds')!
    .split('.')
  const mock = { ...defaultRuns, ...options.runs }[run]
  const toTime = (name: string, otherwise: number) =>
    Date.parse(url.searchParams.get(name) ?? '') || otherwise
  const start = Math.max(toTime('startTime', START), T0[run] - 24 * HOUR)
  const end = Math.min(
    toTime('endTime', END),
    mock.end ? Date.parse(mock.end) : END,
  )
  const events = []
  for (let time = Math.ceil(start / HOUR) * HOUR; time <= end; time += HOUR) {
    const value = parameter === 'flow' ? mock.values(time) : 200
    events.push({ ...piDate(time), value: value.toFixed(2), flag: '0' })
  }
  const header = {
    type: 'instantaneous',
    moduleInstanceId: 'Coastal_forecast',
    locationId: location,
    parameterId: parameter,
    qualifierId: mock.qualifiers ?? ['main'],
    timeStep: { unit: 'hour', multiplier: '1' },
    startDate: piDate(start),
    endDate: piDate(end),
    forecastDate: piDate(
      (run === 'now' ? options.forecastT0?.(parameter) : undefined) ?? T0[run],
    ),
    missVal: '-999.0',
    stationName: location,
    units: mock.unit ?? 'm3/s',
  }
  const onlyHeaders = url.searchParams.get('onlyHeaders') === 'true'
  const members = options.ensemble ? ['1', '2'] : [undefined]
  return {
    version: '1.34',
    timeZone: '0.0',
    timeSeries: members.map((member) => ({
      header: member
        ? { ...header, ensembleId: 'E', ensembleMemberId: member }
        : header,
      events: onlyHeaders ? undefined : events,
    })),
  }
}

async function mockWebService(page: Page, options: MockOptions = {}) {
  /** All requests that are only for the previous run */
  const requests: string[] = []
  await page.route('**/test-fews/**', async (route: Route) => {
    const url = new URL(route.request().url())
    const name = url.pathname.split('/').at(-1)!
    const ids = url.searchParams.get('taskRunIds') ?? ''
    const series = url.searchParams.get('timeSeriesIds') ?? ''
    const isForPrevious =
      url.searchParams.has('workflowId') ||
      (name === 'actions' && ids !== '') ||
      series.endsWith('.before')
    if (isForPrevious) requests.push(name + url.search)
    if ((await options.onRequest?.(name, url)) === 'fail')
      return route.fulfill({ status: 500, body: 'Internal Server Error' })
    // As FEWS does without a format
    if (name === 'taskruns' && !url.searchParams.has('documentFormat'))
      return route.fulfill({ body: '<TaskRuns/>', contentType: 'text/xml' })
    const json = () => {
      if (name === 'timeseries') return timeSeries(url, options)
      if (name === 'actions') {
        const run = ids.replace('run-', '') || (options.current?.() ?? 'now')
        const location = url.searchParams.get('locationIds') ?? 'north'
        return actions(location, run, options.bars)
      }
      if (name === 'taskruns') {
        const taskRuns = options.taskRuns ?? [taskRun('now'), taskRun('before')]
        return {
          taskRuns: ids
            ? [taskRun('new'), taskRun('now')].filter(({ id }) =>
                ids.split(',').includes(id),
              )
            : taskRuns,
        }
      }
      if (name === 'workflows')
        return { workflows: [{ id: 'coastal', name: 'Coastal model' }] }
      return {}
    }
    // The page can be gone, or the request stopped
    await route.fulfill({ json: json() }).catch(() => undefined)
  })
  return requests
}

const button = (page: Page) =>
  page.getByRole('button', { name: 'Previous run', exact: true })
const note = (page: Page) => page.getByTestId('previous-run-note')
/** The lines of series, by whether they are dashed */
const dashed = (page: Page) =>
  page.locator('.chart-container path[stroke-dasharray="5 4"]')
const legendNames = (page: Page) =>
  page.locator('[data-name="chart-legend-v5"], .chart-v5').first()

test('asks nothing before it is switched on, and shows both runs with T0', async ({
  mount,
  page,
}) => {
  const requests = await mockWebService(page)
  await mount(story)
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.chart-container > svg')).toBeVisible()
  await expect(note(page)).toHaveCount(0)
  await expect(dashed(page)).toHaveCount(0)
  expect(requests).toEqual([])

  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(note(page)).toContainText(
    'Compared with the previous run, T0 25 Dec, 20:00',
  )
  await expect(note(page)).toContainText(
    '26 Dec, 08:00 – 4 Jan, 08:00, the forecast time that both runs have',
  )
  await expect(note(page)).toContainText(
    'Above 390 High: this run first on 29 Dec, 06:00; previous run first on 1 Jan, 22:00 (this run 3 d 16 h earlier)',
  )
  await expect(note(page)).toContainText(
    'Both runs stay below 900 Extreme in this time.',
  )
  await expect(note(page)).toContainText(
    'Highest in this time: this run 500 m3/s on 31 Dec, 12:00; previous run 420 m3/s on 2 Jan, 12:00 (this run 80 m3/s higher, 2 d earlier)',
  )
  await expect(dashed(page)).not.toHaveCount(0)
  await expect(legendNames(page)).toContainText('T0 26 Dec, 08:00')
  await expect(legendNames(page)).toContainText(
    'Previous run, T0 25 Dec, 20:00',
  )
  await expectNoViolations(page, '[data-testid="previous-run-note"]')
  await expectNoViolations(page, '[data-testid="run-line"]')
  if (shots) await page.screenshot({ path: `${shots}/window.png` })

  await button(page).click()
  await expect(note(page)).toHaveCount(0)
  await expect(dashed(page)).toHaveCount(0)
  await expect(legendNames(page)).not.toContainText('Previous run, T0')
})

test('hides, names and zooms as any other series', async ({ mount, page }) => {
  const requests = await mockWebService(page)
  await mount(story)
  await button(page).click()
  await expect(note(page)).toContainText('Highest in this time: this run 500')
  // The lines of the thresholds come later. The note then grows and the plot
  // shrinks, and a plot that is resized during a drag drops the drag.
  await expect(note(page)).toContainText('Both runs stay below 900 Extreme')
  const plot = page.locator('.chart-container > svg')
  const box = (await plot.boundingBox())!
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await page.mouse.move(middle.x, middle.y)
  await expect(
    page.getByText('Flow north · Previous run, T0 25 Dec, 20:00').last(),
  ).toBeVisible()
  await expect(
    page.getByText('Flow north [1] · T0 26 Dec, 08:00').last(),
  ).toBeVisible()

  // Another period of the same runs
  const count = requests.length
  await page.mouse.down()
  await page.mouse.move(middle.x + box.width / 4, middle.y, { steps: 5 })
  await page.mouse.up()
  await expect(page.getByRole('button', { name: /Reset zoom/ })).toBeVisible()
  await expect(note(page)).not.toContainText('26 Dec, 08:00 –')
  await expect(note(page)).toContainText('the forecast time that both runs')
  const more = requests.slice(count)
  expect(more.length).toBeGreaterThan(0)
  expect(more.every((request) => request.startsWith('timeseries'))).toBe(true)
  await page.getByRole('button', { name: /Reset zoom/ }).click()
  await expect(note(page)).toContainText('26 Dec, 08:00 – 4 Jan, 08:00')

  const entry = page.getByRole('button', { name: /Previous run, T0/ }).first()
  await entry.click()
  await expect(entry).toHaveAttribute('aria-pressed', 'false')
  await expect(
    page.getByRole('button', { name: /T0 26 Dec, 08:00/ }).first(),
  ).toHaveAttribute('aria-pressed', 'true')
})

test('has another series when the user chooses it', async ({ mount, page }) => {
  await mockWebService(page)
  await mount(story)
  await button(page).click()
  await expect(note(page)).toContainText('Highest in this time: this run 500')
  await note(page).getByRole('combobox').click()
  await page.getByRole('option', { name: 'Level north [1]' }).click()
  await expect(note(page)).toContainText(
    '200 m3/s on 26 Dec, 08:00 (equally high',
  )
})

test('shows the previous run of bars as light bars', async ({
  mount,
  page,
}) => {
  await mockWebService(page, { bars: true })
  await mount(story)
  await button(page).click()
  // First the line, as before
  await expect(note(page)).toContainText('Highest in this time: this run 500')
  expect(await getBarImages(page)).toEqual([])
  await note(page).getByRole('combobox').click()
  await page.getByRole('option', { name: 'Level north [1]' }).click()
  await expect(note(page)).toContainText('(equally high')
  // Narrow bars are one image
  await expect.poll(() => getBarImages(page)).toEqual([true])
  await expect(
    legendNames(page).locator('svg rect[fill-opacity="0.35"]'),
  ).toHaveCount(1)
  await expect(legendNames(page)).toContainText(
    'Previous run, T0 25 Dec, 20:00',
  )
  if (shots) await page.screenshot({ path: `${shots}/bars.png` })
})

test('does not compare the maximum of a run that ends while it rises', async ({
  mount,
  page,
}) => {
  await mockWebService(page, {
    runs: { before: { ...defaultRuns.before, end: '2027-01-01T08:00:00Z' } },
  })
  await mount(story)
  await button(page).click()
  await expect(note(page)).toContainText(
    'The previous run has values until 1 Jan, 08:00 and is still rising there, so its maximum cannot be compared.',
  )
  await expect(note(page)).not.toContainText('higher')
  await expect(note(page)).toContainText(
    'Above 390 High: this run first on 29 Dec, 06:00; previous run not above in this time',
  )
})

test.describe('says why there is nothing to compare', () => {
  const cases: [string, MockOptions, string][] = [
    [
      'no earlier run',
      { taskRuns: [taskRun('now')] },
      'No earlier run available',
    ],
    [
      'only a run with other settings',
      {
        taskRuns: [
          taskRun('now'),
          taskRun('before', { whatIfScenarioId: 'dry' }),
        ],
      },
      'No earlier run available',
    ],
    [
      'a series with other qualifiers',
      { runs: { before: { ...defaultRuns.before, qualifiers: ['raw'] } } },
      'This series is not in the previous run.',
    ],
    [
      'another unit',
      { runs: { before: { ...defaultRuns.before, unit: 'ft3/s' } } },
      'in another unit',
    ],
    ['an ensemble', { ensemble: true }, 'Ensembles cannot be compared yet.'],
  ]
  for (const [name, options, text] of cases) {
    test(name, async ({ mount, page }) => {
      await mockWebService(page, options)
      await mount(story)
      await button(page).click()
      await expect(note(page)).toContainText(text)
      await expect(dashed(page)).toHaveCount(0)
    })
  }
})

test('tries again after a failure', async ({ mount, page }) => {
  let fails = true
  await mockWebService(page, {
    onRequest: async (_name, url) =>
      fails && url.searchParams.has('workflowId') ? 'fail' : undefined,
  })
  await mount(story)
  await button(page).click()
  await expect(note(page)).toContainText('could not be loaded')
  fails = false
  await note(page).getByRole('button', { name: 'Try again' }).focus()
  await page.keyboard.press('Enter')
  await expect(note(page)).toContainText('Highest in this time: this run 500')
  // The button is gone, but not the place of the user on the page
  await expect(note(page)).toBeFocused()
})

/** Zooms in on the part of the chart after its middle */
async function zoom(page: Page) {
  // The chart can still be giving room to the note, so that a drag is lost
  await expect(async () => {
    const plot = page.locator('.chart-container > svg')
    const box = (await plot.boundingBox())!
    const y = box.y + box.height / 2
    await page.mouse.move(box.x + box.width / 2, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.75, y, { steps: 5 })
    await page.mouse.up()
    await expect(page.getByRole('button', { name: /Reset zoom/ })).toBeVisible({
      timeout: 1000,
    })
  }).toPass()
}

test('leaves room for the time axis in a low window', async ({
  mount,
  page,
}) => {
  await mockWebService(page)
  await mount(story, { width: '390px', height: '400px' })
  await button(page).click()
  await expect(note(page)).toContainText('Highest in this time')
  await expect
    .poll(async () => {
      const plot = await page.locator('.chart-container > svg').boundingBox()
      const text = await note(page).boundingBox()
      return text!.y - (plot!.y + plot!.height)
    })
    .toBeGreaterThanOrEqual(0)
  // The rest of the text can be reached with the keyboard
  await expect(note(page)).toHaveAttribute('tabindex', '0')
})

test('says that this run could not be loaded, not the previous one', async ({
  mount,
  page,
}) => {
  let fails = false
  await mockWebService(page, {
    onRequest: async (_name, url) =>
      fails && url.searchParams.get('timeSeriesIds')?.endsWith('.now')
        ? 'fail'
        : undefined,
  })
  await mount(story)
  await button(page).click()
  await expect(note(page)).toContainText('Highest in this time: this run 500')
  fails = true
  await zoom(page)
  await expect(note(page)).toContainText(
    'The values of this run could not be loaded.',
  )
  fails = false
  await note(page).getByRole('button', { name: 'Try again' }).click()
  await expect(note(page)).toContainText('Highest in this time: this run')
})

test('says that the chart has a newer run than its display', async ({
  mount,
  page,
}) => {
  let forecastT0 = T0.now
  await mockWebService(page, { forecastT0: () => forecastT0 })
  await mount(story)
  await button(page).click()
  await expect(note(page)).toContainText('Highest in this time: this run 500')
  forecastT0 = T0.new
  await zoom(page)
  await expect(note(page)).toContainText('values of a newer run')
  await expect(dashed(page)).toHaveCount(0)
  await button(page).click()
  await expect(note(page)).toHaveCount(0)
})

test('compares nothing when only some series have the newer run', async ({
  mount,
  page,
}) => {
  // The level still has the run of the display, the flow a later one
  const requests = await mockWebService(page, {
    forecastT0: (parameter) => (parameter === 'level' ? T0.now : T0.new),
  })
  await mount(story)
  await button(page).click()
  await expect(note(page)).toContainText('values of a newer run')
  await expect(dashed(page)).toHaveCount(0)
  expect(requests).toEqual([])
})

test('names a level that this run passes after the shared time', async ({
  mount,
  page,
}) => {
  await mockWebService(page, {
    runs: {
      now: { values: peak(500, '2027-01-02T12:00:00Z') },
      before: { values: () => 200, end: '2026-12-30T08:00:00Z' },
    },
  })
  await mount(story)
  await button(page).click()
  await expect(note(page)).toContainText(
    'Above 390 High: this run only after this time, on 31 Dec, 06:00; previous run not above in this time',
  )
  await expect(note(page)).not.toContainText('below 390')
  await expect(note(page)).toContainText(
    'This run gets higher after this time: 500 m3/s on 2 Jan, 12:00.',
  )
  await expect(note(page)).not.toContainText('m3/s higher')
  if (shots) await page.screenshot({ path: `${shots}/later.png` })
})

test('finds the previous run in the display of a node', async ({
  mount,
  page,
}) => {
  const requests = await mockWebService(page)
  await mount(story, { node: true })
  await button(page).click()
  await expect(note(page)).toContainText('Highest in this time: this run 500')
  const actions = requests.filter((request) => request.startsWith('actions'))
  expect(actions).toHaveLength(1)
  expect(actions[0]).toContain('nodeId=coast')
  expect(actions[0]).toContain('taskRunIds=run-before')
})

test('keeps the text of the switch while there is room', async ({
  mount,
  page,
}) => {
  await mockWebService(page)
  for (const theme of ['light', 'dark']) {
    await mount(story, { width: '600px', theme })
    const off = (await button(page).boundingBox())!
    await expect(button(page)).toHaveText('Previous run')
    await expect(button(page).locator('[data-name="ui-icon"]')).toHaveCount(1)
    await button(page).click()
    await expect(button(page)).toHaveText('Previous run')
    // On is not only another colour: it has a check mark too
    await expect(button(page).locator('[data-name="ui-icon"]')).toHaveCount(2)
    expect((await button(page).boundingBox())!.x).toBe(off.x)
    await expect(note(page)).toContainText('Highest in this time: this run 500')
    if (shots)
      await page.screenshot({ path: `${shots}/switch-600-${theme}.png` })
  }
})

test('a late answer does not land in another chart', async ({
  mount,
  page,
}) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  const stopped: string[] = []
  page.on('requestfailed', (request) => stopped.push(request.url()))
  const requests = await mockWebService(page, {
    onRequest: async (_name, url) => {
      if (url.searchParams.has('workflowId')) await held
    },
  })
  await mount(story)
  await button(page).click()
  await expect(note(page)).toContainText('Loading')
  await expect.poll(() => requests.length).toBe(1)
  await page.getByRole('button', { name: 'Other location' }).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  await expect
    .poll(() => stopped.some((url) => url.includes('workflowId')))
    .toBe(true)
  release()
  await expect(legendNames(page)).toContainText('south')
  await expect(note(page)).toHaveCount(0)
  await expect(dashed(page)).toHaveCount(0)
  expect(requests).toHaveLength(1)
})

test('stops loading when it is switched off', async ({ mount, page }) => {
  const stopped: string[] = []
  page.on('requestfailed', (request) => stopped.push(request.url()))
  const requests = await mockWebService(page, {
    onRequest: async (name, url) => {
      const isSeries = url.searchParams.get('timeSeriesIds')?.endsWith('before')
      if (
        name === 'timeseries' &&
        isSeries &&
        !url.searchParams.has('onlyHeaders')
      )
        await new Promise(() => {})
    },
  })
  await mount(story)
  await button(page).click()
  await expect.poll(() => requests.length).toBe(4)
  await button(page).click()
  await expect
    .poll(() => stopped.some((url) => url.includes('.before')))
    .toBe(true)
  expect(requests).toHaveLength(4)
})

test('the current run becomes the previous one after a new run', async ({
  mount,
  page,
}) => {
  let current = 'now'
  await mockWebService(page, {
    current: () => current,
    taskRuns: [taskRun('new'), taskRun('now'), taskRun('before')],
  })
  await mount(story)
  await button(page).click()
  await expect(note(page)).toContainText('T0 25 Dec, 20:00')
  current = 'new'
  await page.getByRole('button', { name: 'Ask again' }).click()
  await expect(note(page)).toContainText('previous run, T0 26 Dec, 08:00')
  await expect(note(page)).toContainText(
    'Highest in this time: this run 480 m3/s on 31 Dec, 12:00; previous run 500 m3/s on 31 Dec, 12:00 (this run 20 m3/s lower, at the same time)',
  )
})

test('is not in the table and not in the older charts', async ({
  mount,
  page,
}) => {
  await mockWebService(page)
  const component = await mount(story)
  await button(page).click()
  await expect(note(page)).toContainText('Highest')
  await component.getByRole('radio', { name: 'Table' }).click()
  await expect(note(page)).toHaveCount(0)
  await expect(page.getByRole('table')).toBeVisible()
  await expect(page.getByRole('table')).not.toContainText('Previous run')
  await expect(button(page)).toHaveCount(0)

  await mount(story, { engine: 'v4' })
  await expect(page.getByTestId('run-line')).toBeVisible()
  await expect(button(page)).toHaveCount(0)
})

test('fits on a phone', async ({ mount, page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockWebService(page)
  await mount(story, { theme: 'dark', width: '100%' })
  await button(page).click()
  await expect(note(page)).toContainText('Highest in this time: this run 500')
  const box = (await note(page).boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(390)
  expect(
    await note(page).evaluate((node) => node.scrollWidth - node.clientWidth),
  ).toBeLessThanOrEqual(0)
  if (shots) await page.screenshot({ path: `${shots}/window-390-dark.png` })
})

test('shows all of its states without violations', async ({ mount, page }) => {
  for (const theme of ['light', 'dark']) {
    const component = await mount('timeseries/PreviousRun/States', { theme })
    await expect(component.getByTestId('failed')).toContainText('Try again')
    await expectNoViolations(page, '[data-testid="ui-frame"]')
    if (shots)
      await page.screenshot({
        path: `${shots}/states-${theme}.png`,
        fullPage: true,
      })
  }
})
