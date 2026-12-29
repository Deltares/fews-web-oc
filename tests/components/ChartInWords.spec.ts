/** What a screen reader gets of a chart: its name and a text about the values */
import { expect, test, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'

const runs = 'charts/v5/ChartRuns/Runs'
const states = 'charts/v5/TimeSeriesChartV5/ChartStates'
const thresholds = 'charts/v5/ThresholdLines/Thresholds'

const FORECAST =
  '[1] Forecast [m³/s], Example river model, T0 28 Dec, 12:00, current. ' +
  'Forecast: 1.03 now, highest 4.40 on 30 Dec, 04:00, falling at its last value, no values after 31 Dec, 06:00.'
const HINDCAST =
  '[1] Hindcast [m³/s], T0 28 Dec, 12:00. Only until T0: always 1.00.'
const PERIOD = 'Period in view: 25 Dec, 12:00 to 31 Dec, 12:00.'

/** Of each chart, from the accessibility tree of the browser */
async function readCharts(page: Page) {
  const session = await page.context().newCDPSession(page)
  const { root } = await session.send('DOM.getDocument')
  const { nodeIds } = await session.send('DOM.querySelectorAll', {
    nodeId: root.nodeId,
    selector: '.chart-container',
  })
  const charts = []
  for (const nodeId of nodeIds) {
    const { nodes } = await session.send('Accessibility.getPartialAXTree', {
      nodeId,
      fetchRelatives: false,
    })
    const [{ role, name, description }] = nodes
    charts.push({
      role: role?.value as string,
      name: name?.value as string,
      description: (description?.value ?? '') as string,
    })
  }
  await session.detach()
  return charts
}

const readTexts = async (page: Page) =>
  (await readCharts(page)).map(({ description }) => description)

const item = (index: number, options: object = {}) => ({
  request: `s${index}`,
  legend: `Station ${index + 1}`,
  type: 'line',
  lineStyle: 'solid',
  color: '#1e88e5',
  visibleInLegend: true,
  visibleInPlot: true,
  visibleInTable: true,
  yAxis: { axisPosition: 'left', axisLabel: 'Water level' },
  ...options,
})
const high = { value: 2.5, label: 'High', color: '#ff0000' }

test('a chart has its title as name and its values as description', async ({
  mount,
  page,
}) => {
  const component = await mount(runs, { runs: 1 })
  await expect
    .poll(() => readCharts(page))
    .toEqual([
      {
        role: 'image',
        name: 'Discharge',
        description: `${FORECAST} [1] Hindcast [m³/s]. Only until T0: always 1.00. ${PERIOD}`,
      },
    ])
  // Not said when it changes, not a stop for the tab key, not to be seen
  const text = component.locator('[data-chart-in-words]')
  expect(await text.evaluate((element) => element.tabIndex)).toBe(-1)
  expect(await text.boundingBox()).toMatchObject({ width: 1, height: 1 })
  expect(
    await text.evaluate((element) =>
      element.closest('[aria-live], [role="status"], [role="alert"]'),
    ),
  ).toBeNull()
  await expectNoViolations(page)
})

test('the current run comes first, and the others are short', async ({
  mount,
  page,
}) => {
  await mount(runs, { runs: 3, level: 4 })
  // Only the first hindcast has the level
  await expect
    .poll(() => readTexts(page))
    .toEqual([
      `${FORECAST} ${HINDCAST} ` +
        '[2] Forecast [m³/s], T0 28 Dec, 00:00. Forecast from 28 Dec, 12:00: highest 4.15 on 30 Dec, 07:00, no values after 31 Dec, 04:00. ' +
        '[3] Forecast [m³/s], T0 27 Dec, 12:00. Forecast from 28 Dec, 12:00: highest 3.90 on 30 Dec, 10:00, no values after 31 Dec, 02:00. ' +
        'And 2 more series. The compared series are below their levels shown. 5 series are not compared with a level. ' +
        PERIOD,
    ])
})

test('it is of the period in view, right after a zoom', async ({
  mount,
  page,
}) => {
  const component = await mount(runs, { runs: 1 })
  await expect
    .poll(() => readTexts(page))
    .toEqual([expect.stringMatching(/4\.40/)])
  await component.update({ runs: 1, zoom: [-30, 10] })
  await expect
    .poll(() => readTexts(page))
    .toEqual([
      '[1] Forecast [m³/s], Example river model, T0 28 Dec, 12:00, current. ' +
        // The last two values are the same in two decimals, so not "rising"
        'Forecast: 1.03 now, highest 1.03 on 28 Dec, 21:00, at its highest at the end. ' +
        '[1] Hindcast [m³/s]. Only until T0: always 1.00. ' +
        'Period in view: 27 Dec, 06:00 to 28 Dec, 22:00.',
    ])
})

test('it has no series that is hidden in the legend', async ({
  mount,
  page,
}) => {
  const component = await mount(runs, { runs: 2 })
  await expect
    .poll(() => readTexts(page))
    .toEqual([expect.stringContaining('[1] Hindcast')])
  await component
    .locator('.chart-legend button[data-legend-entry]')
    .filter({ hasText: '[1] Hindcast' })
    .click()
  await expect
    .poll(() => readTexts(page))
    .toEqual([expect.not.stringContaining('[1] Hindcast')])
  expect(await readTexts(page)).toEqual([
    expect.stringMatching(/\[1\] Forecast .*\[2\] Forecast .*\[2\] Hindcast/),
  ])
})

test('it stays as it is when another time is selected', async ({
  mount,
  page,
}) => {
  const props = {
    subplots: [[item(0, { thresholds: [high] })], [item(1)]],
    data: { s0: {}, s1: {} },
    now: 80,
  }
  const component = await mount(thresholds, props)
  await expect
    .poll(() => readTexts(page))
    .toEqual([
      expect.stringMatching(/Station 1 .* Above High \(2\.5 m\)/),
      expect.stringContaining('Station 2'),
    ])
  const before = await readTexts(page)
  expect(before[1]).not.toContain('level')
  await page.evaluate(() => {
    const counter = window as unknown as { changes: number }
    counter.changes = 0
    const observer = new MutationObserver(
      (records) => (counter.changes += records.length),
    )
    for (const text of document.querySelectorAll('[data-chart-in-words]'))
      observer.observe(text, {
        attributes: true,
        characterData: true,
        childList: true,
        subtree: true,
      })
  })
  for (const hour of ['06', '12', '18'])
    await component.update({ ...props, selected: `2026-12-22T${hour}:00:00Z` })
  // Longer than the pause before a new text
  await page.waitForTimeout(500)
  expect(await readTexts(page)).toEqual(before)
  expect(
    await page.evaluate(
      () => (window as unknown as { changes: number }).changes,
    ),
  ).toBe(0)
})

test('it says nothing about values before these are loaded', async ({
  mount,
  page,
}) => {
  await mount(thresholds, {
    subplots: [[item(0, { thresholds: [high] }), item(1)]],
    data: { s0: {} },
  })
  await expect.poll(() => readTexts(page)).toEqual(['Loading…'])
})

test('a chart with a message has that as its description', async ({
  mount,
  page,
}) => {
  await mount(states, { kind: 'noValues' })
  await expect
    .poll(() => readTexts(page))
    .toEqual([
      'No values from 3 to 22 May 2026.',
      expect.stringMatching(
        /^Level second \[m\]\. .* The values are in the view “Table”\.$/,
      ),
    ])
})

test('a series that is not complete says so', async ({ mount, page }) => {
  await mount(states, { kind: 'partly' })
  await expect
    .poll(() => readTexts(page))
    .toEqual([
      expect.stringContaining('some values could not be loaded.'),
      expect.stringContaining('Level second'),
    ])
})

test('it is in the language of the user', async ({ mount, page }) => {
  await mount(thresholds, {
    subplots: [[item(0, { thresholds: [high] })]],
    data: { s0: {} },
    locale: 'de',
  })
  await expect
    .poll(() => readTexts(page))
    .toEqual([
      expect.stringMatching(
        /^Station 1 \[m\]\. Werte: .*Höchstwert .* Mehrmals über High \(2,?\.?5 m\), zuerst vom .* Sichtbarer Zeitraum: /,
      ),
    ])
})

test('a chart without a time axis only has a name', async ({ mount, page }) => {
  await mount('charts/v5/TimeSeriesChartV5/ValueAxis')
  await page.waitForTimeout(500)
  expect(await readCharts(page)).toEqual([
    { role: 'image', name: 'Water level (m)', description: '' },
  ])
})
