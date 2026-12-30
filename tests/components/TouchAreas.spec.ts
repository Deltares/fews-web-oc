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
async function expectNoFaults(
  bar: Locator,
  faults: (report: TouchReport) => object = faultsOf,
): Promise<TouchReport> {
  let report: TouchReport | undefined
  await expect(async () => {
    report = await measureTouchAreas(bar)
    expect(report.areas.length).toBeGreaterThan(0)
    expect(faults(report)).toEqual(noFaults)
  }).toPass({ timeout: 10_000 })
  return report!
}

const areaOf = (
  { areas }: Pick<TouchReport, 'areas'>,
  name: string | RegExp,
) => {
  const area = areas.find((area) =>
    typeof name === 'string' ? area.name === name : name.test(area.name),
  )
  if (!area) throw new Error(`No control "${name}"`)
  return area
}

/** The bars as if their buttons were as small for touch as they were drawn */
async function setSmall(page: Page, small: boolean): Promise<void> {
  await page.evaluate((small) => {
    const roots = [
      document.documentElement,
      ...document.querySelectorAll<HTMLElement>('[data-density]'),
    ]
    for (const { style } of roots) {
      if (small) {
        style.setProperty('--ui-control-height-bar', '2rem')
        style.setProperty('--ui-target-size', '0px')
      } else {
        style.removeProperty('--ui-control-height-bar')
        style.removeProperty('--ui-target-size')
      }
    }
  }, small)
}

/** Areas of 44px may not cost a row in a bar, or height of a chart */
async function expectSameAsSmall(
  page: Page,
  widths: number[],
  measure: (width: number) => Promise<unknown>,
): Promise<void> {
  await setSmall(page, true)
  const small = new Map<number, unknown>()
  for (const width of widths) {
    let last: unknown
    await expect(async () => {
      const before = last
      last = await measure(width)
      expect(last).toEqual(before)
    }).toPass({ intervals: [120] })
    small.set(width, last)
  }
  await setSmall(page, false)
  for (const width of widths) {
    await expect
      .poll(() => measure(width), { message: `${width}px`, intervals: [120] })
      .toEqual(small.get(width))
  }
}

const range = (from: number, to: number, step: number) =>
  Array.from(
    { length: Math.floor((to - from) / step) + 1 },
    (_, index) => from + index * step,
  )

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
  // Two rows: the buttons, and below them the title, which is long
  expect(await heightOf(bar)).toBe(72)
})

test('the toolbar of a chart has two rows at most', async ({ mount, page }) => {
  await mount('timeseries/TimeSeriesWindow/Toolbar', {
    ...touch,
    width: '100%',
  })
  const bar = page.locator('.window-bar')
  await expect(bar).toBeVisible()
  for (const width of range(260, 560, 10)) {
    await page.setViewportSize({ width: width + 32, height: 600 })
    await expect
      .poll(() => heightOf(bar), { message: `${width}px`, intervals: [120] })
      .toBeLessThanOrEqual(72)
  }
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

  for (const { height, placement, rows, legendHeight } of [
    { height: '420px', placement: 'upper right', rows: 4, legendHeight: 202 },
    { height: '420px', placement: 'lower left', rows: 4, legendHeight: 202 },
    // Only the button to open it
    { height: '240px', placement: 'upper right', rows: 0, legendHeight: 34 },
  ]) {
    test(`has a whole area for its button on a plot of ${height}, ${placement}`, async ({
      mount,
      page,
    }) => {
      const items = await display(
        page,
        names.map((name) => ({ name: `Discharge Weir ${name}` })),
      )
      const size = { width: '358px', height }
      await mount(story, {
        ...touch,
        ...size,
        placement,
        items,
        maxLines: 'All',
      })
      const legend = page.locator('.chart-legend')
      await expect(legend.locator('[data-legend-entry]')).toHaveCount(rows)
      await expect(legend.locator('[data-legend-more]')).toBeVisible()
      // The title above the first entry is not a control: no area goes over it
      const report = await expectNoFaults(legend, ({ overlaps, covered }) => ({
        ...noFaults,
        overlaps,
        covered,
      }))
      const button = areaOf(report, rows ? 'Show all series' : /^Legend/)
      // A pixel is lost where the legend does not begin on a whole one
      expect(button.width).toBeGreaterThanOrEqual(43)
      expect(button.height).toBeGreaterThanOrEqual(43)
      for (const { height } of report.areas) {
        expect(height).toBeGreaterThanOrEqual(35)
      }
      expect(await heightOf(legend)).toBe(legendHeight)
    })
  }
})

test.describe('the run line', () => {
  for (const { width, runs, height } of [
    { width: 358, runs: 'many', height: 57 },
    { width: 381, runs: 'many', height: 57 },
    { width: 390, runs: 'many', height: 45 },
    { width: 423, runs: 'many', height: 45 },
    { width: 700, runs: 'many', height: 45 },
    { width: 358, runs: 'nonCurrent', height: 45 },
    // "+2" is narrow
    { width: 358, runs: 'manyCurrent', height: 57 },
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
        expect(area.height).toBeGreaterThanOrEqual(43)
      }
      expect(await heightOf(line)).toBe(height)
    })
  }
})

test.describe('a page with charts', () => {
  for (const { height, runs, widths } of [
    { height: 360, runs: 1, widths: range(200, 700, 20) },
    { height: 360, runs: 3, widths: range(300, 780, 20) },
    // In a narrower window the name of the plot is beside small buttons only
    { height: 844, runs: 3, widths: range(340, 680, 20) },
  ]) {
    test(`has charts as high as with small buttons: ${runs} runs, ${height}px high`, async ({
      mount,
      page,
    }) => {
      test.slow()
      await page.setViewportSize({ width: 640, height })
      await page.clock.install({ time: NOW })
      await mockCharts(page, { runs })
      await mount('layouts/DefaultLayout/Page', {
        start: '/topology/t/node/inland/real-series',
      })
      const bar = page.locator('.window-bar')
      const line = page.getByTestId('run-line').first()
      const plot = page
        .locator('.chart-container > svg > rect:not([data-layer])')
        .first()
      await expect(plot).toBeAttached()
      await expectSameAsSmall(page, widths, async (width) => {
        await page.setViewportSize({ width, height })
        await page.clock.runFor(1000)
        return {
          bar: await heightOf(bar),
          line: (await heightOf(line)) > 45 ? await heightOf(line) : 'one row',
          isInBar: (await bar.getByTestId('run-line').count()) > 0,
          plot: await heightOf(plot),
        }
      })
    })
  }

  for (const { size, height, leastSwitch = 43 } of [
    // The name of the plot is beside the buttons
    { size: phone, height: 56 },
    // The line can just fit in one row here, by the font: that goes before
    // room between its two switches
    { size: { width: 320, height: 844 }, height: 92, leastSwitch: 37 },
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
      const switches = ['Compare runs', 'Previous run']
      const runs = await expectNoFaults(
        line,
        ({ small, overlaps, covered }) => ({
          overlaps,
          covered,
          small: small.filter(
            (text) =>
              leastSwitch >= 43 ||
              !switches.some((name) => text.includes(name)),
          ),
        }),
      )
      const least = switches.map((name) => ({ name, px: leastSwitch }))
      for (const { name, px } of [...least, { name: /^\+\d/, px: 43 }]) {
        expect(areaOf(runs, name).width).toBeGreaterThanOrEqual(px)
        expect(areaOf(runs, name).height).toBeGreaterThanOrEqual(px)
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
    // The names of the nodes are a stand-in for the menus below
    const others = areas.filter(({ name }) => !/Inland|Coastal/.test(name))
    expect(others.length).toBeGreaterThanOrEqual(3)
    for (const { height } of others) expect(height).toBeGreaterThanOrEqual(43)
  })
})

for (const story of ['ColumnMenu/Links', 'TreeMenu/Tree']) {
  test(`the rows of a menu are 44px high: ${story}`, async ({
    mount,
    page,
  }) => {
    const component = await mount(`general/${story}`, touch)
    const expectRows = async (names: RegExp[]) => {
      await expect(component.getByText(names.at(-1)!)).toBeVisible()
      await expect(async () => {
        const report = await expectNoFaults(component)
        for (const name of names) {
          const { width, height } = areaOf(report, name)
          expect(height, String(name)).toBeGreaterThanOrEqual(43)
          expect(width, String(name)).toBeGreaterThanOrEqual(200)
        }
      }).toPass()
    }
    const closed = [/^Meteorology/, /^Manual/]
    if (story.startsWith('Column')) await expectRows([/^Rivers/, ...closed])
    else
      await expectRows([/^Rivers/, /^Water levels/, /^Discharges/, ...closed])
    if (!story.startsWith('Column')) return

    // One level down, with the way back above it
    await component.getByText('Rivers').tap()
    await expectRows([/^Rivers/, /^Water levels/, /^Discharges/])
  })
}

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

test('the card for a message is on one line in a narrow panel', async ({
  mount,
  page,
}) => {
  const writing = page.locator('.new-log-card')
  for (const width of [240, 260, 280, 294, 300, 358]) {
    await mount('logdisplay/LogLevelFilter/SidePanel', { ...touch, width })
    await page.getByPlaceholder('Enter log message...').tap()
    await page.getByPlaceholder('Enter log message...').fill('Text')
    await expect.poll(() => heightOf(writing), `${width}px`).toBe(154)
    const report = await expectNoFaults(writing)

    // The card cuts off what is outside it
    const card = (await writing.boundingBox())!
    for (const name of ['Log level', 'Insert current route', 'Close']) {
      const { box, height } = areaOf(report, name)
      expect(height, name).toBeGreaterThanOrEqual(43)
      expect(box.top, name).toBeGreaterThanOrEqual(card.y)
      expect(box.right, name).toBeLessThanOrEqual(card.x + card.width)
    }
    // The longest name fits
    const value = page.locator(
      '.new-log-card__level [data-slot="select-value"]',
    )
    expect(
      await value.evaluate((text) => text.scrollWidth - text.clientWidth),
      `${width}px`,
    ).toBeLessThanOrEqual(0)
  }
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

test.describe('the panels of a dashboard', () => {
  const story = 'dashboard/DashboardDisplay/Panels'
  const names = [
    'River overview · Charts',
    'River overview · Dynamic report',
    'Bulletin',
    'Coast',
  ]
  const rowOf = (page: Page, name: string) =>
    page.getByRole('region', { name, exact: true }).locator('[data-panel-row]')
  const moreOf = (page: Page, name: string) =>
    page.getByRole('button', { name: `More for ${name}` })
  const chart = (page: Page) => page.getByRole('region', { name: names[0] })

  /** Below each other in a column of a width that can change */
  async function open(
    page: Page,
    mount: (id: string, props: object) => unknown,
    width: number,
  ) {
    await page.setViewportSize({ width: 1000, height: 1750 })
    await mockDashboardWebService(page, {
      charts: { charts: 1 },
      depths: true,
      reportLocations: 12,
      css: `.dashboard-container {
        grid-template-columns: ${width}px 1fr;
        grid-template-rows: repeat(4, 400px);
        grid-template-areas: 'a .' 'b .' 'c .' 'd .';
        overflow: auto;
      }`,
    })
    await mount(story, { ...touch, width: 900, height: 1700, map: true })
    await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible()
    await expect(page.locator('.chart-v5')).toHaveCount(1)
    await expect(page.locator('[data-panel-row]')).toHaveCount(4)
  }
  const setWidth = (page: Page, width: number) =>
    page.evaluate((width) => {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(
        `.dashboard-container { grid-template-columns: ${width}px 1fr !important }`,
      )
      document.adoptedStyleSheets = [sheet]
    }, width)

  for (const width of [200, 320, 390]) {
    test(`have a row of buttons that work at ${width}px`, async ({
      mount,
      page,
    }) => {
      await open(page, mount, width)
      for (const name of names) {
        const { areas } = await expectNoFaults(rowOf(page, name))
        for (const area of areas) {
          expect(area.width, area.name).toBeGreaterThanOrEqual(43)
          expect(area.height, area.name).toBeGreaterThanOrEqual(43)
        }
        expect(await heightOf(rowOf(page, name))).toBe(56)
      }
      // The rest is in the menu
      for (const name of names) {
        const more = moreOf(page, name)
        if (!(await more.isVisible())) continue
        await more.tap()
        const menu = page.getByRole('menu').first()
        const items = menu.getByRole('menuitem')
        await expect(items.first()).toBeVisible()
        for (const item of await items.all()) {
          expect(await heightOf(item)).toBeGreaterThanOrEqual(44)
        }
        await page.keyboard.press('Escape')
        await expect(menu).toBeHidden()
      }
    })
  }

  test('have a list with a search field that works', async ({
    mount,
    page,
  }) => {
    await open(page, mount, 200)
    await moreOf(page, names[1]).tap()
    await page.getByRole('menuitem', { name: /^Location/ }).tap()
    const search = page.getByRole('combobox', { name: 'Filter options' })
    await expect(search).toBeFocused()
    const { areas } = await measureTouchAreas(
      page.locator('.panel-row-menu__search [popover]').first(),
    )
    expect(areaOf({ areas }, /^Filter options/).height).toBeGreaterThanOrEqual(
      43,
    )
    for (const option of (await page.getByRole('option').all()).slice(0, 4)) {
      expect(await heightOf(option)).toBeGreaterThanOrEqual(40)
    }
  })

  test('have as much in the row as with small buttons', async ({
    mount,
    page,
  }) => {
    test.slow()
    await open(page, mount, 200)
    await expectSameAsSmall(page, range(200, 700, 20), async (width) => {
      await setWidth(page, width)
      return page.locator('[data-panel-row]').evaluateAll((rows) =>
        rows.map((row) => ({
          height: Math.round(row.getBoundingClientRect().height),
          inMenu: row.querySelectorAll('[data-row-place="menu"]').length,
          name: Math.round(
            row.querySelector('h2')!.getBoundingClientRect().width,
          ),
        })),
      )
    })
  })

  test('have buttons that come to rest', async ({ mount, page }) => {
    await open(page, mount, 200)
    const row = rowOf(page, names[0])
    for (const width of range(330, 480, 10)) {
      await setWidth(page, width)
      await page.waitForTimeout(150)
      const changes = await row.evaluate(async (element) => {
        let count = 0
        const observer = new MutationObserver((all) => (count += all.length))
        observer.observe(element, { attributes: true, subtree: true })
        await new Promise((done) => setTimeout(done, 200))
        observer.disconnect()
        return count
      })
      expect(changes, `${width}px`).toBe(0)
    }
    await setWidth(page, 680)
    const download = chart(page).getByRole('button', { name: /^Download/ })
    await expect
      .poll(async () => Math.round((await download.boundingBox())!.width))
      .toBe(44)

    // The search field of the report is only in a wide row
    const { areas } = await measureTouchAreas(rowOf(page, names[1]))
    const search = areaOf({ areas }, 'Search for locations')
    expect(search.height).toBeGreaterThanOrEqual(43)
  })

  test('in one column scroll next to the time slider, which covers nothing', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 430, height: 844 })
    await mockDashboardWebService(page, {
      charts: { charts: 1 },
      depths: true,
    })
    await mount(story, {
      ...touch,
      width: 390,
      height: 780,
      map: true,
      locations: true,
    })
    const column = page.locator('.dashboard-container[data-column]').last()
    const map = page.getByRole('region', { name: 'Coast', exact: true })
    await expect(page.locator('.elevation-slider')).toBeAttached()
    await expect(page.locator('.threshold-key')).toBeAttached()
    await expect(page.locator('.datetime-slider')).toBeVisible()
    const scroll = () => column.evaluate((element) => element.scrollTop)
    await expect(async () => {
      await column.evaluate((element) => element.scrollTo(0, 10_000))
      const before = await scroll()
      await page.waitForTimeout(200)
      expect(await scroll()).toBe(before)
      expect(before).toBeGreaterThan(300)
    }).toPass()

    // The last panel, down to its end
    const { areas } = await expectNoFaults(map)
    const depth = areaOf({ areas }, 'Elevation')
    expect(depth.area.bottom).toBeGreaterThanOrEqual(depth.box.bottom - 1)
    const fold = map.locator('.threshold-key button[aria-expanded]')
    await fold.tap()
    await expect(fold).toHaveAttribute('aria-expanded', 'true')

    // One finger right above the area of the slider
    const track = (await page
      .locator('.datetime-slider [data-slot="slider-control"]')
      .last()
      .boundingBox())!
    const time = page.getByRole('slider', { name: 'Selected time' })
    const chosen = await time.getAttribute('aria-valuetext')
    const fingers = await useFingers(page)
    const from = { x: 330, y: track.y + track.height - 44 - 2 }
    await column.evaluate((element) => element.scrollBy(0, -150))
    const before = await scroll()
    await fingers.drag([from], [{ x: from.x, y: from.y - 80 }])
    await expect.poll(scroll).toBeGreaterThan(before + 40)
    expect(await time.getAttribute('aria-valuetext')).toBe(chosen)
  })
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

test.describe('the size bar', () => {
  const sizeOf = async (control: Locator) => {
    const { width, height } = (await control.boundingBox())!
    return [Math.round(width), Math.round(height)]
  }

  for (const [density, wide, narrow] of [
    ['touch', [44, 44], [32, 44]],
    ['compact', [24, 24], [24, 24]],
  ] as const) {
    test(`of a button: ${density}`, async ({ mount, page }) => {
      await mount('ui/button/UiButton/Bar', { density })
      const button = (name: string) => page.getByRole('button', { name })
      expect(await sizeOf(button('Close wide'))).toEqual(wide)
      // Only as wide as there is room, in place of a row more
      const [width, height] = await sizeOf(button('Close narrow'))
      expect(width).toBeGreaterThanOrEqual(narrow[0])
      expect(width).toBeLessThanOrEqual(wide[0])
      expect(height).toBe(narrow[1])
      expect(await heightOf(page.getByTestId('narrow'))).toBe(narrow[1])
    })
  }

  test('of a segmented control', async ({ mount, page }) => {
    const heights = async (density: string) => {
      await mount('ui/segmented/UiSegmentedControl/Bar', { density })
      return Promise.all(
        ['Panel sm', 'Panel bar'].map((name) =>
          heightOf(page.getByRole('radiogroup', { name })),
        ),
      )
    }
    const [small, bar] = await heights('touch')
    expect(small).toBeLessThan(44)
    expect(bar).toBe(44)
    const [smallForMouse, barForMouse] = await heights('compact')
    expect(barForMouse).toBe(smallForMouse)
  })
})
