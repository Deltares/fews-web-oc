import {
  test,
  expect as baseExpect,
  type Locator,
  type Page,
} from '@playwright/test'
import { expectNoViolations } from './axe'
import {
  defaultRuns,
  mockWebService,
  peak,
  taskRun,
  type MockOptions,
} from './runMocks'

const story = 'timeseries/PreviousRun/Window'
const shots = process.env.RUN_COMPARISON_SHOTS
const expect = baseExpect.configure({ timeout: 15_000 })

test.use({ timezoneId: 'UTC' })

const comparison = (page: Page) =>
  page.getByRole('button', { name: 'Compare runs', exact: true })
const previousRun = (page: Page) =>
  page.getByRole('button', { name: 'Previous run', exact: true })
const note = (page: Page) => page.getByTestId('previous-run-note')
const table = (page: Page) => page.getByTestId('run-comparison-table')
const rows = (page: Page) => table(page).locator('tbody tr')

const taskRuns = ['now', 'before', 'first'].map((id) => taskRun(id))
const three: MockOptions = { shown: ['now', 'before', 'first'], taskRuns }
const picked = ['run-before', 'run-first']

/** The ids of the series of which the values are asked */
function listenToValues(page: Page) {
  const ids: string[] = []
  page.on('request', (request) => {
    const { searchParams } = new URL(request.url())
    const id = searchParams.get('timeSeriesIds')
    if (id && searchParams.get('onlyHeaders') !== 'true') ids.push(id)
  })
  return ids
}

test('compares two runs in sentences', async ({ mount, page }) => {
  await mockWebService(page, { shown: ['now', 'before'], taskRuns })
  await mount(story, { picked: ['run-before'] })
  await expect(comparison(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(note(page)).toContainText(
    '[1] 26 Dec, 08:00 compared with [2] 25 Dec, 20:00',
  )
  await expect(note(page)).toContainText(
    '26 Dec, 08:00 – 4 Jan, 08:00, the forecast time that both runs have',
  )
  await expect(note(page)).toContainText(
    'Highest in this time: [1] 500 m3/s on 31 Dec, 12:00; [2] 420 m3/s on 2 Jan, 12:00 ([1] 80 m3/s higher, 2 d earlier)',
  )
  await expect(table(page)).toHaveCount(0)
  await expectNoViolations(page, '[data-testid="previous-run-note"]')
  if (shots) await page.screenshot({ path: `${shots}/two.png` })
})

test('compares three runs in a table, without more requests', async ({
  mount,
  page,
}) => {
  const values = listenToValues(page)
  await mockWebService(page, three)
  await mount(story, { picked })
  const shown = page.getByRole('table', {
    name: 'Compared from 26 Dec, 08:00 to 4 Jan, 08:00, the forecast time that all compared runs have',
  })
  await expect(shown).toBeVisible()
  await expect(shown.getByRole('columnheader')).toHaveText([
    'Run',
    'Highest',
    'When',
    'Against [1]',
    'Above 390 High',
  ])
  await expect(shown.getByRole('rowheader')).toHaveText([
    '[1] 26 Dec, 08:00',
    '[2] 25 Dec, 20:00',
    '[3] 25 Dec, 08:00',
  ])
  await expect(rows(page).nth(1).getByRole('cell')).toHaveText([
    '420 m3/s',
    '2 Jan, 12:00',
    '80 m3/s lower, 2 d later',
    'from 1 Jan, 22:00',
  ])
  await expect(note(page)).toContainText(
    'All compared runs stay below 900 Extreme in this time.',
  )
  // Each series once, as the chart draws it
  expect(values.toSorted()).toEqual([...new Set(values)].toSorted())
  expect(values).toHaveLength(6)
  await expectNoViolations(page, '[data-testid="previous-run-note"]')
  await expectNoViolations(page, '[data-testid="run-line"]')
  if (shots) await page.screenshot({ path: `${shots}/three.png` })

  await comparison(page).click()
  await expect(comparison(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(note(page)).toHaveCount(0)
})

test('is off until the user picks a run or asks for it', async ({
  mount,
  page,
}) => {
  await mockWebService(page, three)
  await mount(story)
  await expect(comparison(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(note(page)).toHaveCount(0)
  await comparison(page).click()
  await expect(rows(page)).toHaveCount(3)
})

test('is not there with one run', async ({ mount, page }) => {
  await mockWebService(page)
  await mount(story)
  await expect(previousRun(page)).toBeVisible()
  await expect(comparison(page)).toHaveCount(0)
})

test('names a run that still rises at its end, and does not compare it', async ({
  mount,
  page,
}) => {
  await mockWebService(page, {
    ...three,
    runs: { before: { ...defaultRuns.before, end: '2027-01-01T08:00:00Z' } },
  })
  await mount(story, { picked })
  await expect(rows(page).nth(1)).toContainText(
    'still rising then: not compared',
  )
  await expect(rows(page).nth(1)).not.toContainText('lower')
  // The others are compared until their own end
  await expect(table(page)).toContainText('to 4 Jan, 08:00')
  await expect(rows(page).nth(2)).toContainText('40 m3/s lower, 12 h earlier')
})

test('says that a run is a what-if or of another model', async ({
  mount,
  page,
}) => {
  const other = {
    current: false,
    workflowId: 'other',
    whatIfScenarioId: 'dry',
  }
  await mockWebService(page, {
    ...three,
    runs: { first: { ...defaultRuns.first, taskRun: other } },
  })
  await mount(story, { picked })
  await expect(rows(page).nth(2)).toContainText(
    '[3] What-if 25 Dec, 08:00 other',
  )
  await expect(rows(page).nth(0)).toContainText(
    '[1] 26 Dec, 08:00 Coastal model',
  )
  await expect(note(page)).toContainText('The runs are of different models.')
})

test('has the previous run as one more row', async ({ mount, page }) => {
  await mockWebService(page, { shown: ['now', 'first'], taskRuns })
  await mount(story, { picked: ['run-first'] })
  await expect(note(page)).toContainText('compared with [2]')
  await previousRun(page).click()
  await expect(table(page).getByRole('rowheader')).toHaveText([
    '[1] 26 Dec, 08:00',
    '[2] 25 Dec, 08:00',
    'Previous run 25 Dec, 20:00',
  ])
  await expect(rows(page).nth(2)).toContainText('80 m3/s lower, 2 d later')
  await expect(note(page)).toHaveCount(1)
})

test('has no second copy of a run that is picked too', async ({
  mount,
  page,
}) => {
  const values = listenToValues(page)
  await mockWebService(page, three)
  await mount(story, { picked })
  await expect(rows(page)).toHaveCount(3)
  const count = values.length
  await previousRun(page).click()
  await expect(note(page).last()).toContainText('is in the chart already')
  await expect(rows(page)).toHaveCount(3)
  expect(values).toHaveLength(count)
})

test('compares with the previous run when that is in the chart already', async ({
  mount,
  page,
}) => {
  await mockWebService(page, { shown: ['now', 'before'], taskRuns })
  await mount(story)
  await expect(comparison(page)).toHaveAttribute('aria-pressed', 'false')
  await previousRun(page).click()
  await expect(note(page).first()).toContainText(
    '[1] 26 Dec, 08:00 compared with [2] 25 Dec, 20:00',
  )
  await expect(note(page).first()).toContainText('[1] 80 m3/s higher')
  await previousRun(page).click()
  await expect(note(page)).toHaveCount(0)
})

test('does not say since when a run is above a level that starts above it', async ({
  mount,
  page,
}) => {
  const first = {
    values: peak(800, '2027-01-04T08:00:00Z'),
    start: '2026-12-28T00:00:00Z',
  }
  const end = '2026-12-31T20:00:00Z'
  const runs = {
    now: { ...defaultRuns.now, end },
    before: { values: peak(380, '2026-12-30T12:00:00Z'), end },
  }
  await mockWebService(page, { ...three, runs: { ...runs, first } })
  const component = await mount(story, { picked })
  const cells = rows(page).nth(2).getByRole('cell')
  await expect(cells).toHaveText([
    '800 m3/s',
    '4 Jan, 08:00',
    'still rising then: not compared',
    'already on 28 Dec, 00:00, since when is not known',
  ])
  await expect(rows(page).nth(1).getByRole('cell').last()).toHaveText('not')
  await component.unmount()

  // Also when all of its values are after the time of the others
  const after = { ...first, start: '2027-01-02T00:00:00Z' }
  const low = { values: peak(300, '2026-12-30T12:00:00Z'), end }
  await mockWebService(page, {
    ...three,
    runs: { now: low, before: low, first: after },
  })
  await mount(story, { picked })
  await expect(cells).toHaveText([
    '800 m3/s',
    '4 Jan, 08:00',
    'still rising then: not compared',
    'already on 2 Jan, 00:00, since when is not known',
  ])
  await expect(note(page)).toContainText('is above 900 Extreme in this time.')
  await expect(note(page)).not.toContainText('above 390')
})

test('has the levels that runs that are still rising pass', async ({
  mount,
  page,
}) => {
  const rising = (max: number) => ({
    values: peak(max, '2027-01-04T08:00:00Z'),
  })
  await mockWebService(page, {
    ...three,
    runs: { now: rising(950), before: rising(940), first: rising(930) },
  })
  await mount(story, { picked })
  // Until the last of the values in the rows
  await expect(table(page)).toContainText(
    'to 4 Jan, 08:00; no two runs can be compared',
  )
  await expect(table(page).getByRole('columnheader')).toHaveText([
    'Run',
    'Highest',
    'When',
    'Against [1]',
    'Above 390 High',
    'Above 900 Extreme',
  ])
  for (const [index, time] of ['3 Jan, 08:00', '3 Jan, 13:00'].entries())
    await expect(rows(page).nth(index)).toContainText(`from ${time}`)
  await expect(note(page)).not.toContainText('below')
  await expect(note(page)).not.toContainText('None of the loaded')
})

test('names a run that is loading, and one that failed', async ({
  mount,
  page,
}) => {
  const { promise, resolve } = Promise.withResolvers<void>()
  await mockWebService(page, {
    ...three,
    onRequest: async (_, url) => {
      if (!url.searchParams.get('timeSeriesIds')?.endsWith('.first')) return
      await promise
      return 'fail'
    },
  })
  await mount(story, { picked })
  await expect(rows(page)).toHaveCount(3)
  await expect(rows(page).nth(2)).toContainText('[3]')
  await expect(rows(page).nth(2)).toContainText('Loading…')
  await expect(note(page)).toContainText(
    'None of the loaded values is above 900 Extreme in this time.',
  )
  resolve()
  await expect(rows(page).nth(2)).toContainText(
    'Its values could not be loaded: not compared',
  )
  // Readers do not get the whole table again
  await expect(page.locator('[aria-live]').filter(table(page))).toHaveCount(0)
})

test('does not compare ensembles, and says so', async ({ mount, page }) => {
  await mockWebService(page, { ...three, ensemble: true })
  await mount(story, { picked })
  await expect(note(page)).toContainText('Ensembles cannot be compared yet.')
  await expect(table(page)).toHaveCount(0)
})

test('scrolls in its own area in a narrow and low window', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockWebService(page, {
    ...three,
    runs: { first: { values: peak(950, '2026-12-31T00:00:00Z') } },
  })
  await mount(story, { picked, width: '100%', height: '560px' })
  await expect(rows(page)).toHaveCount(3)
  // On is a check mark on the icon, that takes no room of its own
  expect((await comparison(page).boundingBox())!.width).toBeLessThan(40)
  const area = note(page)
  await expect(area).toHaveAttribute('tabindex', '0')
  const caption = (await table(page).locator('caption span').boundingBox())!
  expect(caption.x + caption.width).toBeLessThanOrEqual(390)
  if (shots) await page.screenshot({ path: `${shots}/three-390.png` })
  await area.focus()
  await page.keyboard.press('End')
  await area.evaluate((node) => node.scrollTo({ left: node.scrollWidth }))
  // The run stays in view beside its values
  await expect(rows(page).nth(2).getByRole('rowheader')).toBeInViewport()
  await expect(rows(page).nth(2).getByRole('cell').last()).toBeInViewport()
  const pageWidth = await page.evaluate(
    () => document.documentElement.scrollWidth,
  )
  expect(pageWidth).toBeLessThanOrEqual(390)
  const plot = (await page.locator('.chart-container > svg').boundingBox())!
  const text = (await note(page).boundingBox())!
  expect(text.y).toBeGreaterThanOrEqual(plot.y + plot.height)
  if (shots) await page.screenshot({ path: `${shots}/three-390-end.png` })
})

test('shows a run without scrolling in a low window, and keeps the headings', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 500 })
  await mockWebService(page, three)
  const props = { picked, width: '100%' }
  const component = await mount(story, { ...props, height: '420px' })
  await expect(rows(page)).toHaveCount(3)
  const area = (await note(page).boundingBox())!
  const first = (await rows(page).nth(0).boundingBox())!
  if (shots) await page.screenshot({ path: `${shots}/three-low.png` })
  expect(first.y + first.height).toBeLessThanOrEqual(area.y + area.height)

  // So low that the headings would be out of view
  await component.unmount()
  await mount(story, { ...props, height: '300px' })
  await expect(rows(page)).toHaveCount(3)
  await note(page).evaluate((node) => node.scrollTo({ top: 1000 }))
  const heading = table(page).getByRole('columnheader').first()
  const top = (await heading.boundingBox())!.y
  expect(Math.abs(top - (await note(page).boundingBox())!.y)).toBeLessThan(3)
  await expect(rows(page).last()).toBeInViewport()
  if (shots) await page.screenshot({ path: `${shots}/three-low-end.png` })
})

test('shows all of its tables without violations', async ({ mount, page }) => {
  for (const theme of ['light', 'dark']) {
    const component = await mount('timeseries/RunComparison/States', { theme })
    await expect(component.getByTestId('six').locator('tbody tr')).toHaveCount(
      6,
    )
    await expectNoViolations(page, '[data-testid="ui-frame"]')
  }
})

test('has its caption on one line, also when the table is narrower', async ({
  mount,
}) => {
  const component = await mount('timeseries/RunComparison/States')
  const heights = await component
    .locator('caption span')
    .evaluateAll((all) =>
      all.map(
        (caption) =>
          caption.getBoundingClientRect().height /
          Number.parseFloat(getComputedStyle(caption).lineHeight),
      ),
    )
  expect(heights.length).toBeGreaterThan(5)
  expect(Math.max(...heights)).toBeLessThan(1.5)
})

test('a picked run looks the same in the panel, on the map and in the chart', async ({
  mount,
  page,
}) => {
  const whatIf = { current: false, whatIfScenarioId: 'dry' }
  await page.setViewportSize({ width: 1320, height: 700 })
  await mockWebService(page, {
    shown: ['now', 'new', 'before', 'first'],
    oneSeries: true,
    taskRuns: [
      taskRun('now'),
      taskRun('new', whatIf),
      taskRun('before'),
      taskRun('first'),
    ],
    runs: { new: { ...defaultRuns.new, taskRun: whatIf } },
  })
  const component = await mount(story, {
    panel: true,
    theme: 'dark',
    picked: ['run-new', 'run-before', 'run-first'],
    colors: ['#80cbc4', '#ffa000', '#1a1a5e'],
  })
  const panel = component.getByTestId('panel')
  const getMark = (parent: Locator) =>
    parent.getByTestId('run-mark').evaluate((mark) => {
      const line = mark.querySelector('line')!
      return {
        number: mark.textContent?.trim(),
        dash: line.getAttribute('stroke-dasharray'),
        color: getComputedStyle(line).stroke,
      }
    })
  const chart = component.locator('.chart-container > svg').first()
  await expect(
    chart.locator('text').filter({ hasText: /^\[\d\]$/ }),
  ).toHaveCount(4)

  // The run line has the T0 of each number, that of the what-if run too
  await component
    .getByTestId('run-line')
    .getByTestId('run-line-more')
    .first()
    .click()
  await expect(
    page.getByRole('dialog').getByTestId('run-line-index'),
  ).toHaveText(['[1]', '[2]', '[3]', '[4]'])
  await expect(page.getByRole('dialog').getByRole('listitem')).toContainText([
    '26 Dec 2026, 08:00',
    /What-if.*26 Dec 2026, 20:00/,
    '25 Dec 2026, 20:00',
    '25 Dec 2026, 08:00',
  ])
  await page.keyboard.press('Escape')

  const colors = new Set<string>()
  for (const [index, id] of ['new', 'before', 'first'].entries()) {
    const card = panel.locator(`[data-task-run-id="run-${id}"]`)
    await expect(card.getByTestId('run-mark')).toHaveText(`[${index + 2}]`)
    const mark = await getMark(card)
    colors.add(mark.color)

    // The line in the chart
    const line = chart.locator(`path[stroke-dasharray="${mark.dash}"]`)
    await expect(line.first()).toHaveCSS('stroke', mark.color)
    // The legend
    const entry = component
      .locator('[data-legend-entry]')
      .filter({ hasText: `[${index + 2}]` })
    await expect(
      entry.locator(`[stroke-dasharray="${mark.dash}"]`).first(),
    ).toHaveCSS('stroke', mark.color)

    // The control of the map
    await card.getByRole('button', { name: /^Show on map: / }).click()
    const onMap = component
      .getByTestId('map')
      .getByRole('button', { name: 'Select task run' })
    await expect(onMap.getByTestId('run-mark')).toHaveText(`[${index + 2}]`)
    expect(await getMark(onMap)).toEqual(mark)
  }
  expect(colors.size).toBe(3)
  if (shots) await page.screenshot({ path: `${shots}/panel.png` })
})
