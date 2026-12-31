import { test, expect as baseExpect, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'
import {
  T0,
  defaultRuns,
  mockWebService,
  taskRun,
  type MockOptions,
} from './runMocks'

const story = 'timeseries/PreviousRun/Window'
const shots = process.env.PREVIOUS_RUN_SHOTS
const expect = baseExpect.configure({ timeout: 15_000 })

test.use({ timezoneId: 'UTC' })

const button = (page: Page) =>
  page.getByRole('button', { name: 'Previous run', exact: true })
const note = (page: Page) => page.getByTestId('previous-run-note')
const chart = (page: Page) => page.locator('.chart-container > svg').first()
const panel = (page: Page) => page.getByTestId('panel')
const result = (page: Page) => page.getByTestId('previous-run-result')
/** What the run line says to readers */
const status = (page: Page) => page.getByTestId('run-line').getByRole('status')
const card = (page: Page, id: string) =>
  panel(page).locator(`[data-task-run-id="run-${id}"]`)
const onMap = (page: Page) =>
  page.getByTestId('map').getByRole('button', { name: 'Show task runs' })
const entry = (page: Page, number: number) =>
  page.locator('[data-legend-entry]').filter({ hasText: `[${number}]` })

const COMPARED = '[1] 26 Dec, 08:00 compared with [2] 25 Dec, 20:00'

/** The requests for the runs of the workflow, which only a search makes */
const searches = (requests: string[]) =>
  requests.filter((request) => request.includes('workflowId'))

/** The panel says what is current relative to now */
async function mountWithPanel(page: Page, mount: (props: object) => unknown) {
  // A clock that runs: a fixed one stops the checkbox of the panel
  await page.clock.install({ time: new Date('2026-12-26T12:00:00Z') })
  await page.setViewportSize({ width: 1320, height: 700 })
  await mount({ panel: true })
  await expect(card(page, 'before')).toBeVisible()
}

test('asks nothing before it is pressed, and picks the previous run', async ({
  mount,
  page,
}) => {
  const requests = await mockWebService(page)
  await mount(story)
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(chart(page)).toBeVisible()
  await expect(note(page)).toHaveCount(0)
  expect(requests).toEqual([])

  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(note(page)).toContainText(COMPARED)
  await expect(note(page)).toContainText(
    '26 Dec, 08:00 – 4 Jan, 08:00, the forecast time that both runs have',
  )
  await expect(note(page)).toContainText(
    'Above 390 High: [1] first on 29 Dec, 06:00; [2] first on 1 Jan, 22:00 ([1] 3 d 16 h earlier)',
  )
  await expect(note(page)).toContainText(
    'Highest in this time: [1] 500 m3/s on 31 Dec, 12:00; [2] 420 m3/s on 2 Jan, 12:00 ([1] 80 m3/s higher, 2 d earlier)',
  )
  await expect(note(page)).toHaveCount(1)
  // All series of the display have that run
  await expect(entry(page, 2).first()).toContainText('Flow north [2]')
  await expect(entry(page, 2).nth(1)).toContainText('Level north [2]')
  // One run is searched, and each series of it is asked once, as for a tick
  expect(searches(requests)).toHaveLength(1)
  expect(
    requests.filter((request) => request.includes('.before')),
  ).toHaveLength(2)
  await expectNoViolations(page, '[data-testid="previous-run-note"]')
  await expectNoViolations(page, '[data-testid="run-line"]')

  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(note(page)).toHaveCount(0)
  await expect(entry(page, 2)).toHaveCount(0)
})

test('is a pick in the panel, and leaves the map on the current run', async ({
  mount,
  page,
}) => {
  await mockWebService(page)
  await mountWithPanel(page, (props) => mount(story, props))
  await button(page).click()
  await expect(note(page)).toContainText(COMPARED)
  await expect(panel(page)).toContainText('1 picked')
  await expect(card(page, 'before').getByRole('checkbox')).toBeChecked()
  await expect(card(page, 'before').getByTestId('run-mark')).toHaveText('[2]')
  // The map can show a run now, and does not
  await expect(onMap(page)).toHaveAttribute('aria-pressed', 'false')

  await panel(page).getByRole('button', { name: 'Clear picked runs' }).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(note(page)).toHaveCount(0)
})

test('is pressed for a tick once a search found the previous run', async ({
  mount,
  page,
}) => {
  const requests = await mockWebService(page, {
    taskRuns: [taskRun('now'), taskRun('before'), taskRun('first')],
  })
  await mountWithPanel(page, (props) => mount(story, props))
  const tick = (id: string) => card(page, id).getByRole('checkbox').click()
  // The panel lists only the runs with data for its place, so it does not tell
  await tick('before')
  await expect(panel(page)).toContainText('1 picked')
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(panel(page)).toContainText('1 picked')

  await button(page).click()
  await expect(panel(page)).not.toContainText('1 picked')
  await tick('first')
  await expect(panel(page)).toContainText('1 picked')
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  await tick('before')
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  expect(searches(requests)).toHaveLength(1)
})

test('has no second copy of a run that is picked already', async ({
  mount,
  page,
}) => {
  const requests = await mockWebService(page)
  await mount(story, { picked: ['run-before'] })
  await expect(note(page)).toContainText(COMPARED)
  // Only the press can tell that it is the previous one
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  const count = requests.length
  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(note(page)).toContainText(COMPARED)
  expect(requests.slice(count)).toEqual(searches(requests))
})

test('is still pressed after a reload, and then takes the run away', async ({
  mount,
  page,
}) => {
  await mockWebService(page)
  await mount(story)
  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')

  // The address brings the pick back
  await page.reload()
  await mount(story, { picked: ['run-before'] })
  await expect(note(page)).toContainText(COMPARED)
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(entry(page, 2)).toHaveCount(0)
})

test('shows that it searches, and a second press stops it', async ({
  mount,
  page,
}) => {
  const { promise, resolve } = Promise.withResolvers<void>()
  const stopped: string[] = []
  page.on('requestfailed', (request) => stopped.push(request.url()))
  const requests = await mockWebService(page, {
    onRequest: async (_name, url) => {
      if (url.searchParams.has('workflowId')) await promise
    },
  })
  await mount(story)
  const before = (await button(page).boundingBox())!
  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-busy', 'true')
  await expect(status(page)).toHaveText('Loading')
  expect(await button(page).boundingBox()).toEqual(before)
  await expect.poll(() => requests.length).toBe(1)
  await button(page).click()
  await expect(button(page)).not.toHaveAttribute('aria-busy', 'true')
  await expect
    .poll(() => stopped.some((url) => url.includes('workflowId')))
    .toBe(true)
  resolve()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(entry(page, 2)).toHaveCount(0)
  expect(requests).toHaveLength(1)
})

test('a late answer does not pick a run in another display', async ({
  mount,
  page,
}) => {
  const { promise, resolve } = Promise.withResolvers<void>()
  const requests = await mockWebService(page, {
    onRequest: async (_name, url) => {
      if (url.searchParams.has('workflowId')) await promise
    },
  })
  await mount(story)
  await button(page).click()
  await expect.poll(() => requests.length).toBe(1)
  await page.getByRole('button', { name: 'Other location' }).click()
  await expect(button(page)).not.toHaveAttribute('aria-busy', 'true')
  resolve()
  await expect(entry(page, 1).first()).toContainText('south')
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(note(page)).toHaveCount(0)
  expect(requests).toHaveLength(1)
})

test.describe('says why nothing is picked', () => {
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
  ]
  for (const [name, options, text] of cases) {
    test(name, async ({ mount, page }) => {
      await mockWebService(page, options)
      await mount(story)
      await button(page).click()
      await expect(note(page)).toContainText(text)
      await expect(status(page)).toContainText(text)
      await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
      await expect(entry(page, 2)).toHaveCount(0)
      // The next press closes the answer
      await button(page).click()
      await expect(note(page)).toHaveCount(0)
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
  await expect(status(page)).toContainText('could not be loaded')
  await expect(result(page)).not.toHaveAttribute('aria-live')
  fails = false
  await note(page).getByRole('button', { name: 'Try again' }).focus()
  await page.keyboard.press('Enter')
  await expect(note(page)).toContainText(COMPARED)
  // The button is gone, but not the place of the user on the page
  await expect(note(page)).toBeFocused()
  // The words of the comparison are read out as they change
  await expect(result(page)).toHaveAttribute('aria-live', 'polite')
})

test('says nothing failed for a button that is pressed by a tick', async ({
  mount,
  page,
}) => {
  let fails = false
  await mockWebService(page, {
    onRequest: async (_name, url) =>
      fails && url.searchParams.has('workflowId') ? 'fail' : undefined,
  })
  await mountWithPanel(page, (props) => mount(story, props))
  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  fails = true
  await button(page).click()
  await expect(note(page)).toContainText('could not be loaded')
  await card(page, 'before').getByRole('checkbox').click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(note(page)).not.toContainText(['could not be loaded'])
})

test('says that the display has no series of the run, which stays picked', async ({
  mount,
  page,
}) => {
  await mockWebService(page, { withheld: ['before'] })
  await mount(story)
  await expect(chart(page)).toBeVisible()
  // Readers only follow a region that was there before its text
  await status(page).evaluate((node) => (node.dataset.seen = 'before'))
  await button(page).click()
  const text = 'This display has no series of the previous run.'
  await expect(note(page)).toContainText(text)
  await expect(status(page)).toHaveText(text)
  await expect(status(page)).toHaveAttribute('data-seen', 'before')
  // And not twice
  await expect(result(page)).not.toHaveAttribute('aria-live')
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  await button(page).click()
  await expect(note(page)).toHaveCount(0)
})

test('says that a series is not in the previous run', async ({
  mount,
  page,
}) => {
  await mockWebService(page, {
    runs: { before: { ...defaultRuns.before, qualifiers: ['raw'] } },
  })
  await mount(story)
  await button(page).click()
  await expect(note(page)).toContainText(
    'Flow north is not in the previous run.',
  )
  await expect(status(page)).toHaveText(
    'Flow north is not in the previous run.',
  )
  await expect(result(page)).not.toHaveAttribute('aria-live')
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('previous-run-note')).toHaveCount(1)
})

test('picks the run of ensembles, which are not compared', async ({
  mount,
  page,
}) => {
  await mockWebService(page, { ensemble: true })
  await mount(story)
  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(note(page)).toContainText('Ensembles cannot be compared yet.')
  await expect(note(page)).toHaveCount(1)
})

test('shows the comparison again after it was switched off', async ({
  mount,
  page,
}) => {
  await mockWebService(page)
  await mount(story)
  await button(page).click()
  await expect(note(page)).toContainText(COMPARED)
  const comparison = page.getByRole('button', { name: 'Compare runs' })
  await comparison.click()
  await expect(note(page)).toHaveCount(0)
  await button(page).click()
  await button(page).click()
  await expect(note(page)).toContainText(COMPARED)
})

test('picks nothing when the chart has a newer run than its display', async ({
  mount,
  page,
}) => {
  const requests = await mockWebService(page, { forecastT0: () => T0.new })
  await mount(story)
  await expect(chart(page)).toBeVisible()
  await expect(page.getByTestId('run-line')).toContainText('26 Dec 2026, 20:00')
  await button(page).click()
  await expect(note(page)).toContainText('values of a newer run')
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  expect(requests).toEqual([])
})

test('is released by a newer run, and the pick stays', async ({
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
  await expect(note(page)).toContainText(COMPARED)
  current = 'new'
  await page.getByRole('button', { name: 'Ask again' }).click()
  await expect(note(page)).toContainText(
    '[1] 26 Dec, 20:00 compared with [2] 25 Dec, 20:00',
  )
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
})

test('has the previous run of the series that the user chooses', async ({
  mount,
  page,
}) => {
  const other = { workflowId: 'inland' }
  await mockWebService(page, {
    shown: ['now', 'before'],
    taskRuns: [
      taskRun('now'),
      taskRun('before', other),
      taskRun('first', other),
    ],
    runs: {
      before: { ...defaultRuns.before, taskRun: other },
      first: { ...defaultRuns.first, taskRun: other },
    },
  })
  await mount(story)
  await button(page).click()
  await expect(note(page).last()).toContainText('No earlier run available')
  await note(page).last().getByRole('combobox').click()
  await page.getByRole('option', { name: 'Flow north [2]' }).click()
  await expect(note(page)).not.toContainText(['No earlier run'])
  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(entry(page, 3).first()).toBeVisible()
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
  await expect(button(page)).toHaveCount(0)

  await mount(story, { engine: 'v4' })
  await expect(page.getByTestId('run-line')).toBeVisible()
  await expect(button(page)).toHaveCount(0)
})

test('asks the display of a node for the run', async ({ mount, page }) => {
  const requests = await mockWebService(page)
  await mount(story, { node: true })
  await button(page).click()
  await expect(note(page)).toContainText(COMPARED)
  const actions = requests.filter((request) => request.startsWith('actions'))
  expect(actions).toHaveLength(1)
  expect(actions[0]).toContain('nodeId=coast')
  expect(actions[0]).toContain('taskRunIds=run-before')
})

for (const [width, hasText] of [
  [1360, true],
  [700, true],
  [440, false],
  [390, false],
] as const) {
  test(`stays under the pointer when it is pressed, at ${width} px`, async ({
    mount,
    page,
  }) => {
    // The window of the story has a margin of its own
    await page.setViewportSize({ width: width + 40, height: 844 })
    await mockWebService(page)
    await mount(story, { width: `${width}px` })
    await expect(chart(page)).toBeVisible()
    expect((await button(page).boundingBox())!.width > 80).toBe(hasText)
    const line = page.getByTestId('run-line')
    const box = (await button(page).boundingBox())!
    const { height } = (await line.boundingBox())!
    const click = () =>
      page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)

    await click()
    await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
    const comparison = page.getByRole('button', { name: 'Compare runs' })
    await expect(comparison).toBeVisible()
    // A check mark, not only a colour
    await expect(button(page).locator('.mdi-check')).toBeVisible()
    await expect(note(page)).toContainText('Highest in this time')
    expect(await button(page).boundingBox()).toEqual(box)
    // At 390 px the runs are a few pixels from a second line, which a wider
    // font than that of this computer takes
    if (width >= 440) expect((await line.boundingBox())!.height).toBe(height)
    const other = (await comparison.boundingBox())!
    expect(other.x + other.width).toBeLessThanOrEqual(box.x)
    expect(other.y).toBe(box.y)
    await expectNoViolations(page, '[data-testid="run-line"]')

    await click()
    await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
    expect(await button(page).boundingBox()).toEqual(box)
  })
}

/** Whether a part of the run text does not fit where it stands */
const isCutOff = (page: Page) =>
  page.getByTestId('run-line').evaluate((line) => {
    const text = line.querySelector(':scope > div > [data-run-text]')!
    const parts = [text, ...text.querySelectorAll('[data-run-entry]')]
    return parts.some((part) => part.scrollWidth > part.clientWidth)
  })

for (const [width, locale, density] of [
  [660, 'en-GB', 'compact'],
  [700, 'de', 'touch'],
  [1360, 'de', 'touch'],
] as const) {
  test(`fits and stays put with text of twice the size, ${width} px ${locale} ${density}`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: width + 80, height: 900 })
    await mockWebService(page)
    await mount(story, {
      width: `${width}px`,
      height: '800px',
      locale,
      density,
    })
    // Twice the text size of the browser; all sizes of text are in rem
    await page.evaluate(
      () => (document.documentElement.style.fontSize = '32px'),
    )
    const previous = page.getByTestId('run-line-previous')
    await expect(chart(page)).toBeVisible()
    await expect.poll(() => isCutOff(page)).toBe(false)
    const box = (await previous.boundingBox())!
    // The text of the switches only from 40rem on, here 1280 px
    expect(box.width > 160).toBe(width >= 1280)
    const click = () =>
      page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)

    await click()
    await expect(previous).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('run-line-comparison')).toBeVisible()
    await expect(previous.locator('.mdi-check')).toBeVisible()
    await expect.poll(() => isCutOff(page)).toBe(false)
    expect(await previous.boundingBox()).toEqual(box)
    await click()
    await expect(previous).toHaveAttribute('aria-pressed', 'false')
  })
}

test('fits on a phone', async ({ mount, page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockWebService(page)
  await mount(story, { theme: 'dark', width: '100%' })
  await button(page).click()
  await expect(note(page)).toContainText('Highest in this time')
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
