import { expect, test, type Locator, type Page } from '@playwright/test'
import { display } from './chartDisplayMocks'
import { mockDashboardWebService } from './dashboardMocks'
import { useFingers } from './fingers'
import { mockCharts, NOW } from './lowWindowMocks'
import { measureTouchAreas, type TouchReport } from './touchAreas'

const touch = { density: 'touch' }
const phone = { width: 390, height: 844 }

test.use({ hasTouch: true, isMobile: true, viewport: phone })
// A context for each test, as the clock of some of them stands still
test.use({ reuseContext: false } as never)

const faultsOf = ({ small, overlaps, covered }: TouchReport) => ({
  small,
  overlaps,
  covered,
})
const noFaults = { small: [], overlaps: [], covered: [] }

/** Waits until the layout is done, and gives what was measured then */
async function expectNoFaults(bar: Locator): Promise<TouchReport> {
  let report: TouchReport | undefined
  await expect(async () => {
    report = await measureTouchAreas(bar)
    expect(report.areas.length).toBeGreaterThan(0)
    expect(faultsOf(report)).toEqual(noFaults)
  }).toPass({ timeout: 10_000 })
  return report!
}

const areaOf = ({ areas }: TouchReport, name: string | RegExp) => {
  const area = areas.find((area) =>
    typeof name === 'string' ? area.name === name : name.test(area.name),
  )
  if (!area) throw new Error(`No control "${name}"`)
  return area
}

const heightOf = async (bar: Locator) =>
  Math.round((await bar.boundingBox())!.height)

test.describe('the helper', () => {
  /** Two buttons of 32px in a bar, each with an area of 44px */
  const bar = (style: { gap: number; height: number; overflow?: string }) => `
    <style>
      body { margin: 40px }
      div { display: flex; align-items: center; width: 200px; gap: ${style.gap}px;
        height: ${style.height}px; overflow: ${style.overflow ?? 'visible'} }
      button { position: relative; width: 32px; height: 32px; border: 0; padding: 0 }
      button::before { content: ''; position: absolute; inset: -6px }
      button:first-child { margin-left: 20px }
    </style>
    <div><button>A</button><button>B</button></div>`

  for (const [title, style, faults] of [
    ['finds nothing wrong', { gap: 12, height: 44 }, noFaults],
    [
      'sees what is cut off',
      { gap: 12, height: 40, overflow: 'hidden' },
      noFaults,
    ],
    [
      'sees an area over a neighbour',
      { gap: 4, height: 44 },
      {
        small: ['A: 36px wide, with 14px beside it'],
        overlaps: ['B: 4px too far to A'],
        covered: [],
      },
    ],
  ] as const) {
    test(title, async ({ page }) => {
      await page.setContent(bar(style))
      const report = await measureTouchAreas(page.locator('div'))
      expect(faultsOf(report)).toEqual(faults)
      expect(areaOf(report, 'B').height).toBe(Math.min(style.height, 44))
    })
  }

  test('sees room that is not used', async ({ page }) => {
    await page.setContent(
      '<div style="width: 90px; padding: 20px"><button style="width: 32px; height: 50px">A</button></div>',
    )
    const { small } = await measureTouchAreas(page.locator('div'))
    expect(small).toEqual(['A: 32px wide, with 98px beside it'])
  })
})

test('the toolbar of a chart has buttons of 44px and is not higher', async ({
  mount,
  page,
}) => {
  await mount('timeseries/TimeSeriesWindow/Toolbar', {
    ...touch,
    width: '358px',
  })
  const bar = page.locator('.window-bar')
  const report = await expectNoFaults(bar)
  for (const { height } of report.areas) {
    expect(height).toBeGreaterThanOrEqual(44)
  }
  // Two rows: the buttons, and below them the title
  expect(await heightOf(bar)).toBe(72)
})

test.describe('the legend', () => {
  const story = 'charts/v5/ChartLegendV5/DisplayLegend'
  const names = ['Forecast', 'Hindcast', 'Upper', 'Measured']

  test('has areas that meet between its rows, and keeps its height', async ({
    mount,
    page,
  }) => {
    const items = await display(
      page,
      names.map((name) => ({ name: `Discharge Weir ${name}` })),
    )
    const size = { width: '358px', height: '420px' }
    await mount(story, { ...touch, ...size, items })
    const list = page.locator('.chart-legend [role="toolbar"]')
    await expect(list.locator('[data-legend-entry]')).toHaveCount(4)
    const report = await expectNoFaults(list)
    const [first, last] = [/Forecast/, /Measured/].map((name) =>
      areaOf(report, name),
    )
    expect(first.box.bottom - first.box.top).toBe(32)
    expect(last.box.top - first.box.top).toBe(36)
    expect(first.height).toBeGreaterThanOrEqual(35)
    // Below the last row there is room
    expect(last.height).toBeGreaterThanOrEqual(44)
    const more = areaOf(report, 'Show all series')
    expect(more.width).toBeGreaterThanOrEqual(44)
    expect(more.height).toBeGreaterThanOrEqual(44)
  })
})

test.describe('the run line', () => {
  for (const { width, runs, height } of [
    { width: 358, runs: 'many', height: 57 },
    { width: 700, runs: 'many', height: 45 },
    { width: 358, runs: 'nonCurrent', height: 45 },
  ]) {
    test(`does not cut off its areas: ${runs}, ${width}px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: 800, height: 600 })
      await mount('timeseries/RunLine/Line', {
        ...touch,
        case: runs,
        width: `${width}px`,
        newerRun: true,
      })
      const line = page.getByTestId('run-line')
      const report = await expectNoFaults(line)
      for (const area of report.areas) {
        expect(area.width).toBeGreaterThanOrEqual(44)
        expect(area.height).toBeGreaterThanOrEqual(44)
      }
      expect(await heightOf(line)).toBe(height)
    })
  }
})

test.describe('a page with charts', () => {
  for (const { size, height } of [
    { size: phone, height: 92 },
    { size: { width: 320, height: 844 }, height: 92 },
    { size: { width: 844, height: 390 }, height: 45 },
  ]) {
    test(`has areas that work at ${size.width}px`, async ({ mount, page }) => {
      await page.setViewportSize(size)
      await page.clock.install({ time: NOW })
      await mockCharts(page, { runs: 3 })
      await mount('layouts/DefaultLayout/Page', {
        start: '/topology/t/node/inland/real-series',
      })
      const bar = page.locator('.window-bar')
      const line = page.getByTestId('run-line').first()
      await expect(line.getByRole('button', { name: 'Compare' })).toBeVisible()
      const report = await expectNoFaults(bar)
      expect(await heightOf(bar)).toBe(height)
      for (const name of ['Chart', 'Table', 'Download time series']) {
        expect(areaOf(report, name).width).toBeGreaterThanOrEqual(43)
        expect(areaOf(report, name).height).toBeGreaterThanOrEqual(43)
      }
      const runs = await expectNoFaults(line)
      for (const name of ['Compare runs', 'Previous run', /^\+\d/]) {
        expect(areaOf(runs, name).width).toBeGreaterThanOrEqual(43)
        expect(areaOf(runs, name).height).toBeGreaterThanOrEqual(43)
      }
      const list = page.locator('.chart-legend [role="toolbar"]').first()
      await expectNoFaults(list)
    })
  }

  test('has a navigation of 44px', async ({ mount, page }) => {
    await page.route('**/test-fews/**', (route) => route.fulfill({ json: {} }))
    await mount('layouts/DefaultLayout/Page')
    await page.getByRole('button', { name: 'Toggle navigation' }).click()
    const navigation = page.getByRole('dialog', { name: 'Main navigation' })
    await expect(async () => {
      expect((await navigation.boundingBox())!.x).toBe(0)
    }).toPass()
    const { areas } = await measureTouchAreas(navigation)
    // The names of the nodes are of the story
    const ours = areas.filter(({ name }) => !/Inland|Coastal/.test(name))
    expect(ours.length).toBeGreaterThanOrEqual(3)
    for (const { height } of ours) expect(height).toBeGreaterThanOrEqual(43)
  })
})

test('the side panel has a header and a footer of 44px', async ({
  mount,
  page,
}) => {
  await page.route('**/test-fews/**', (route) => route.fulfill({ json: {} }))
  await mount('layouts/DefaultLayout/Page')
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByText('Task overview').first().click()
  const panel = page.locator('aside').first()
  for (const [bar, names] of [
    [panel.locator('.weboc-pane-header'), ['Pin panel', 'Close']],
    [panel.locator('[data-name="ui-footer"]'), ['Refresh']],
  ] as const) {
    const report = await expectNoFaults(bar)
    for (const name of names) {
      expect(areaOf(report, name).width).toBeGreaterThanOrEqual(43)
      expect(areaOf(report, name).height).toBeGreaterThanOrEqual(43)
    }
    expect(await heightOf(bar)).toBe(56)
  }
})

test('the message board: filters, message and search', async ({
  mount,
  page,
}) => {
  await mount('logdisplay/LogLevelFilter/SidePanel', { ...touch, width: 358 })
  const filter = page.locator('.log-level-filter')
  const writing = page.locator('.new-log-card')
  const panel = page.locator('aside').last()
  await expect(page.getByText('Forecast approved')).toBeVisible()
  await expectNoFaults(panel)
  // The first filters are still on one line, and Send does not add to the card
  const { y } = (await panel.boundingBox())!
  expect((await filter.boundingBox())!.y - y).toBe(60)
  expect(await heightOf(writing)).toBe(50)

  await page.getByPlaceholder('Enter log message...').tap()
  await page.getByPlaceholder('Enter log message...').fill('Text')
  const report = await expectNoFaults(writing)
  for (const name of ['Log level', 'Insert current route', 'Close', 'Send']) {
    expect(areaOf(report, name).height).toBeGreaterThanOrEqual(44)
  }
  expect(await heightOf(writing)).toBe(154)

  await page.getByRole('button', { name: 'Search' }).tap()
  await expect(page.getByPlaceholder('Search')).toBeVisible()
  await expectNoFaults(panel)
  expect((await filter.boundingBox())!.y - y).toBe(52)
})

test.describe('the time slider', () => {
  const slider = (page: Page) => page.locator('.datetime-slider').last()
  const track = (page: Page) =>
    slider(page).locator('[data-slot="slider-control"]')
  const index = (page: Page) => page.getByTestId('index')
  /** The stories of the slider are wide, and follow the density of the page */
  const open = async (
    page: Page,
    mount: (id: string) => unknown,
    id: string,
  ) => {
    await page.setViewportSize({ width: 1040, height: 600 })
    await mount(`general/DateTimeSlider/${id}`)
    await expect(page.locator('html')).toHaveAttribute('data-density', 'touch')
    await expect(track(page)).toBeVisible()
  }

  for (const [id, height] of [
    ['Marks', 79],
    ['AutoPlay', 80],
    ['Choosing', 80],
    ['Requested', 80],
  ] as const) {
    test(`takes a finger on 44px and is not higher: ${id}`, async ({
      mount,
      page,
    }) => {
      await open(page, mount, id)
      const report = await expectNoFaults(slider(page))
      expect(areaOf(report, 'Selected time').height).toBeGreaterThanOrEqual(43)
      const buttons = report.areas.filter(
        ({ name }) => name !== 'Selected time',
      )
      for (const area of buttons) {
        expect(area.width).toBeGreaterThanOrEqual(43)
        expect(area.height).toBeGreaterThanOrEqual(43)
      }
      expect(await heightOf(slider(page))).toBe(height)
    })
  }

  test('is chosen above the track, and not with the buttons below it', async ({
    mount,
    page,
  }) => {
    await open(page, mount, 'Stateful')
    const box = (await track(page).boundingBox())!
    const fingers = await useFingers(page)
    const x = box.x + box.width / 2
    await expect(index(page)).toHaveText('10')
    // On the row of the marks, and on the map above the panel
    await fingers.tap({ x, y: box.y - 8 })
    await expect(index(page)).toHaveText(/^16\d$/)
    await fingers.tap({ x: box.x + box.width / 4, y: box.y - 24 })
    await expect(index(page)).toHaveText(/^8\d$/)
    const chosen = Number(await index(page).textContent())
    // The highest line of a button, which is right below the track
    const next = (await page
      .getByRole('button', { name: 'Next time step' })
      .boundingBox())!
    await fingers.tap({ x: next.x + next.width / 2, y: next.y + 2 })
    await expect(index(page)).toHaveText(String(chosen + 1))
    await fingers.tap({ x, y: box.y - 40 })
    await expect(index(page)).toHaveText(String(chosen + 1))
  })

  test('opens the frames with a drag up from its area', async ({
    mount,
    page,
  }) => {
    await open(page, mount, 'Stateful')
    const box = (await track(page).boundingBox())!
    const x = box.x + box.width / 2
    const fingers = await useFingers(page)
    await expect(page.getByTestId('snapshots')).toHaveText('false')
    await fingers.drag([{ x, y: box.y - 8 }], [{ x, y: box.y - 48 }])
    await expect(page.getByTestId('snapshots')).toHaveText('true')
  })

  test('has its area over the colour strip too', async ({ mount, page }) => {
    await page.setViewportSize(phone)
    await mount('general/DateTimeSlider/Marks', { width: 360 })
    await expect(page.getByRole('img', { name: /^Highest/ })).toBeVisible()
    const report = await expectNoFaults(slider(page))
    expect(areaOf(report, 'Selected time').height).toBeGreaterThanOrEqual(43)
  })

  test('leaves the label of what repeats its own area', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize(phone)
    await mount('general/DateTimeSlider/AutoPlay', { width: 360 })
    const label = page.getByTestId('rail-loop-length')
    await expect(label).toBeVisible()
    const report = await measureTouchAreas(slider(page))
    const area = areaOf(report, (await label.getAttribute('aria-label')) ?? '')
    expect(area.width).toBeGreaterThanOrEqual(44)
    expect(area.height).toBeGreaterThanOrEqual(43)
  })
})

test('the depth slider takes a finger on 44px, beside its value', async ({
  mount,
  page,
}) => {
  await mount('wms/ElevationSlider/MinMax')
  const report = await expectNoFaults(page.locator('.elevation-slider'))
  expect(areaOf(report, 'Elevation').width).toBeGreaterThanOrEqual(44)
  const value = areaOf(report, '-10')
  expect(value.width).toBeGreaterThanOrEqual(44)
  expect(value.height).toBeGreaterThanOrEqual(44)
})

test.describe('a map', () => {
  test.beforeEach(({ page }) =>
    page.route('**/test-fews/**', (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path d="M8 1 15 15H1Z"/></svg>',
      }),
    ),
  )

  for (const [name, story, props] of [
    ['a phone', 'Phone', { animated: true }],
    ['a high map', 'WithRun', { width: 358, height: 600, levels: 5 }],
    ['a low map', 'WithRun', { width: 844, height: 390, levels: 3 }],
  ] as const) {
    test(`has controls and a slider that work: ${name}`, async ({
      mount,
      page,
    }) => {
      const width = 'width' in props ? props.width + 32 : 390
      await page.setViewportSize({ width, height: 844 })
      await mount(`spatialdisplay/SpatialDisplay/${story}`, {
        ...touch,
        ...props,
      })
      await expect(page.locator('.datetime-slider')).toBeVisible()
      await expect(
        page.getByRole('button', { name: /^Level|levels/ }).first(),
      ).toBeVisible()
      const map = page.locator('[data-testid="map-host"]')
      const report = await expectNoFaults(map)
      expect(areaOf(report, 'Selected time').height).toBeGreaterThanOrEqual(43)
    })
  }

  test('has a row of controls with an arrow of 44px', async ({
    mount,
    page,
  }) => {
    await mount('spatialdisplay/SpatialDisplay/Phone', {
      ...touch,
      phoneControls: 'row',
    })
    const arrow = page.locator('.map-controls-bar__arrow')
    await expect(arrow).toBeVisible()
    expect((await arrow.boundingBox())!.width).toBe(44)
  })
})

test('the bars of a dashboard and its time slider', async ({ mount, page }) => {
  await page.setViewportSize({ width: 960, height: 844 })
  await mockDashboardWebService(page)
  await mount('dashboard/DashboardDisplay/Panels', {
    ...touch,
    width: 900,
    map: true,
  })
  const slider = page.locator('.datetime-slider').last()
  await expect(slider).toBeVisible()
  const report = await expectNoFaults(slider)
  expect(areaOf(report, 'Selected time').height).toBeGreaterThanOrEqual(43)
  for (const bar of await page.locator('[data-name="ui-toolbar"]').all()) {
    await expectNoFaults(bar)
  }
})

test('for a mouse the bars and their buttons stay small', async ({
  mount,
  page,
}) => {
  await mount('timeseries/TimeSeriesWindow/Toolbar', {
    density: 'compact',
    width: '780px',
  })
  const bar = page.locator('.window-bar')
  await page.setViewportSize({ width: 820, height: 600 })
  await expect.poll(() => heightOf(bar)).toBe(40)
  const { areas } = await measureTouchAreas(bar)
  const heights = areas.map(({ box }) => box.bottom - box.top)
  expect(new Set(heights)).toEqual(new Set([24]))
})
