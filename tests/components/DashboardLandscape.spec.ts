import { expect, test, type Page } from '@playwright/test'
import { mockDashboardWebService } from './dashboardMocks'

// A phone on its side: a low window, used with a finger. The rules of the
// column itself are in DashboardColumn.spec.ts.

const story = 'dashboard/DashboardDisplay/Panels'
type Mount = Parameters<Parameters<typeof test>[2]>[0]['mount']
type Size = readonly [width: number, height: number]

const phones: Size[] = [
  [844, 390],
  [740, 360],
  [667, 375],
]
/** The header of the Web OC in a low window */
const HEADER = 44

/** Not the empty copy of the grid, which only measures */
const dashboard = (page: Page) =>
  page.locator('.dashboard-area:not(.dashboard-probe)')
const container = (page: Page) =>
  dashboard(page).locator('> .dashboard-container')
const cards = (page: Page) =>
  container(page).locator('> .dashboard-panel:not(.dashboard-panel--enlarged)')
const isColumn = async (page: Page) =>
  (await container(page).getAttribute('data-column')) !== null
const getScroll = (page: Page) =>
  container(page).evaluate((element) => element.scrollTop)
const scrollTo = (page: Page, top: number) =>
  container(page).evaluate((element, y) => {
    element.scrollTop = y
  }, top)

/** The panels from the top of the dashboard */
const getBoxes = async (page: Page) => {
  const area = (await dashboard(page).boundingBox())!
  const boxes = await cards(page).evaluateAll((all) =>
    all.map((card) => {
      const { y, height } = card.getBoundingClientRect()
      return { y, height }
    }),
  )
  return boxes.map(({ y, height }) => ({
    top: Math.round(y - area.y),
    bottom: Math.round(y - area.y + height),
    height: Math.round(height),
  }))
}

/**
 * The dashboard fills the page below the header, as in the Web OC. By a style
 * sheet, so that it changes at the same time as the window.
 */
async function open(
  mount: Mount,
  page: Page,
  [width, height]: Size,
  props: Record<string, unknown> = {},
) {
  await page.setViewportSize({ width, height })
  await page.addInitScript((header) => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(`
      [data-testid='ui-frame'] { padding: 0 !important; }
      .weboc-layout {
        width: 100vw !important;
        height: calc(100vh - ${header}px) !important;
      }`)
    document.adoptedStyleSheets.push(sheet)
  }, HEADER)
  const component = await mount(story, {
    map: true,
    density: 'touch',
    ...props,
  })
  await expect(cards(page)).toHaveCount(4)
  const box = (await dashboard(page).boundingBox())!
  expect(Math.round(box.width)).toBe(width - 8)
  const resize = ([w, h]: Size) => page.setViewportSize({ width: w, height: h })
  return { component, resize }
}

/** With the time slider and what gives the panels their heights */
async function expectSettled(page: Page) {
  await expect(
    page.getByRole('button', { name: 'Next time step' }),
  ).toBeVisible()
  await expect(cards(page).getByRole('heading', { level: 2 })).toHaveCount(4)
  await expect(async () => {
    const before = await getBoxes(page)
    await page.waitForTimeout(250)
    expect(await getBoxes(page)).toEqual(before)
  }).toPass()
}

/** Records in every frame whether the panels are in a grid or in a column */
const watchLayouts = (page: Page) =>
  page.addInitScript(() => {
    const seen = new Set<string>()
    Object.assign(window, { seen })
    const look = () => {
      const element = document.querySelector(
        '.dashboard-area:not(.dashboard-probe) > .dashboard-container',
      )
      if (element) seen.add(getComputedStyle(element).display)
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
const getLayouts = (page: Page) =>
  page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen])

const grid = (columns: number, rows: string, areas: string, more = '') =>
  `.dashboard-container {
    grid-template: ${rows} / repeat(${columns}, 1fr);
    grid-template-areas: ${areas};
    ${more}
  }`

/** The widths at which it is a column with a finger, and with a mouse */
const grids = {
  'one column': {
    css: grid(1, 'repeat(4, 1fr)', "'a' 'b' 'c' 'd'"),
    finger: [844, 740, 667],
    mouse: [],
  },
  'two columns': {
    css: grid(2, '1fr 1fr', "'a b' 'c d'"),
    finger: [844, 740, 667],
    mouse: [],
  },
  'three columns': {
    css: grid(3, '1fr 1fr', "'a a a' 'b c d'"),
    finger: [844, 740, 667],
    mouse: [740, 667],
  },
  // One row, which fills the height: only too narrow below 768 px
  'four columns': {
    css: grid(4, '1fr', "'a b c d'"),
    finger: [740, 667],
    mouse: [740, 667],
  },
} as const satisfies Record<
  string,
  { css: string; finger: number[]; mouse: number[] }
>

function testGrids(pointer: 'finger' | 'mouse') {
  for (const [name, { css, ...columns }] of Object.entries(grids)) {
    test(`a grid of ${name}`, async ({ mount, page }) => {
      await mockDashboardWebService(page, { css })
      const { resize } = await open(mount, page, phones[0])
      for (const size of [...phones, ...phones.toReversed()]) {
        await resize(size)
        await expect
          .poll(() => isColumn(page), `one column at ${size.join('x')}`)
          .toBe((columns[pointer] as readonly number[]).includes(size[0]))
      }
    })
  }
}

test.describe('a low window with a mouse', () => {
  testGrids('mouse')

  test('narrower than a tablet is measured without content', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page, {
      css: grid(2, 'auto 1fr', "'b b' 'a c' 'd d'"),
    })
    await open(mount, page, [740, 360])
    await expect(page.locator('.dashboard-probe')).toHaveCount(1)
    await expect(
      page.locator('.dashboard-probe .dashboard-panel > *'),
    ).toHaveCount(0)
  })

  test('of a desktop keeps its grid', async ({ mount, page }) => {
    await mockDashboardWebService(page)
    await open(mount, page, [1280, 420], { density: 'compact' })
    await expectSettled(page)
    expect(await isColumn(page)).toBe(false)
    await expect(page.locator('.dashboard-probe')).toHaveCount(0)
  })
})

test.describe('with a finger', () => {
  test.use({ hasTouch: true, isMobile: true })

  testGrids('finger')

  for (const [name, css, expected] of [
    [
      'that scrolls itself and has high panels stays',
      grid(2, '300px 300px', "'a b' 'c d'", 'overflow: auto;'),
      false,
    ],
    [
      'that scrolls itself and has low panels does not',
      grid(2, '150px 150px', "'a b' 'c d'", 'overflow: auto;'),
      true,
    ],
    [
      'with a second row out of reach does not',
      grid(2, '300px 300px', "'a b' 'c d'"),
      true,
    ],
    [
      'with a low report above a row stays',
      grid(3, '44px 1fr', "'b b b' 'a c d'"),
      false,
    ],
    [
      'with a low chart above a row does not',
      grid(3, '44px 1fr', "'a a a' 'b c d'"),
      true,
    ],
  ] as const) {
    test(`a grid ${name}`, async ({ mount, page }) => {
      await mockDashboardWebService(page, { css })
      await open(mount, page, [844, 390])
      await expectSettled(page)
      expect(await isColumn(page)).toBe(expected)
    })
  }

  for (const size of [
    [844, 390],
    [844, 430],
    [932, 430],
  ] as const) {
    for (const rows of ['auto 1fr', 'min-content 1fr']) {
      test(`a report in a row by its content takes the room of the others: ${rows} at ${size.join('x')}`, async ({
        mount,
        page,
      }) => {
        await watchLayouts(page)
        await mockDashboardWebService(page, {
          css: grid(3, rows, "'b b b' 'a c d'"),
        })
        await open(mount, page, size)
        await expectSettled(page)
        expect(await getLayouts(page)).toEqual(['flex'])
      })
    }
    for (const rows of ['48px 1fr', '1fr 5fr']) {
      test(`a report does not count in a row of another height: ${rows} at ${size.join('x')}`, async ({
        mount,
        page,
      }) => {
        await watchLayouts(page)
        await mockDashboardWebService(page, {
          css: grid(3, rows, "'b b b' 'a c d'"),
        })
        await open(mount, page, size)
        await expectSettled(page)
        expect(await getLayouts(page)).toEqual(['grid'])
      })
    }
  }

  for (const [name, props] of [
    ['schematic', { schematic: true }],
    ['web page', {}],
  ] as const) {
    test(`a grid with a low ${name} above a row does not stay`, async ({
      mount,
      page,
    }) => {
      await mockDashboardWebService(page, {
        css: grid(3, '44px 1fr', "'d d d' 'a b c'"),
      })
      await open(mount, page, [844, 390], { map: false, ...props })
      await expect.poll(() => isColumn(page)).toBe(true)
    })
  }

  const titleAboveRow = grid(3, '44px 1fr', "'b b b' 'a c d'")
  const twoByTwo = grid(2, '1fr 1fr', "'a b' 'c d'")
  const slider = (page: Page) =>
    page.getByRole('button', { name: 'Next time step' })

  // Between the two limits: high enough only as long as there is no slider
  for (const [css, size] of [
    [titleAboveRow, [844, 375]],
    [titleAboveRow, [844, 340]],
    [titleAboveRow, [932, 370]],
    [twoByTwo, [900, 490]],
  ] as const) {
    test(`a time slider that comes late changes no layout at ${size.join('x')}`, async ({
      mount,
      page,
    }) => {
      await watchLayouts(page)
      await mockDashboardWebService(page, { css, slowLayer: 'currents' })
      await open(mount, page, size)
      await expect.poll(async () => (await getLayouts(page)).length).toBe(1)
      await expect(slider(page)).toHaveCount(0)
      await expectSettled(page)
      expect(await isColumn(page)).toBe(true)
      expect(await getLayouts(page)).toEqual(['flex'])
    })
  }

  test('a dashboard without a time slider has the layout of one with it', async ({
    mount,
    page,
  }) => {
    await watchLayouts(page)
    await mockDashboardWebService(page, { css: twoByTwo })
    await open(mount, page, [900, 490], { map: false })
    await page.waitForTimeout(1000)
    await expect(slider(page)).toHaveCount(0)
    expect(await getLayouts(page)).toEqual(['flex'])
  })

  test('the height is measured as the time slider has it', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page, {
      css: twoByTwo,
      slowLayer: 'currents',
    })
    await open(mount, page, [844, 390])
    const probe = page.locator('.dashboard-probe')
    await expect(slider(page)).toHaveCount(0)
    const before = (await probe.boundingBox())!.height
    await expect(slider(page)).toBeVisible()
    expect((await probe.boundingBox())!.height).toBeCloseTo(before, 0)
  })

  test('a lower window before the time slider comes is not forgotten', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page, {
      css: titleAboveRow,
      slowLayer: 'currents',
    })
    const { resize } = await open(mount, page, [844, 390])
    await expect(slider(page)).toHaveCount(0)
    expect(await isColumn(page)).toBe(false)
    await resize([844, 340])
    await expectSettled(page)
    expect(await isColumn(page)).toBe(true)
    // And it does not go back with the bars of the browser
    await resize([844, 390])
    await page.waitForTimeout(150)
    expect(await isColumn(page)).toBe(true)
  })

  test('a tablet keeps its grid, also with its keyboard open', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page)
    const { resize } = await open(mount, page, [1024, 768])
    await expectSettled(page)
    expect(await isColumn(page)).toBe(false)
    await expect(page.locator('.dashboard-probe')).toHaveCount(0)
    await page.evaluate(() => {
      const input = document.createElement('input')
      input.style.position = 'fixed'
      document.body.append(input)
      input.focus()
    })
    await resize([1024, 400])
    await page.waitForTimeout(200)
    expect(await isColumn(page)).toBe(false)
  })

  test('the keyboard of the phone does not change the layout', async ({
    mount,
    page,
  }) => {
    // A row with a title above it is high enough, until the keyboard is there
    await mockDashboardWebService(page, {
      css: grid(3, '44px 1fr', "'b b b' 'a c d'"),
    })
    const { resize } = await open(mount, page, [844, 390])
    await expectSettled(page)
    expect(await isColumn(page)).toBe(false)
    await page.evaluate(() => {
      const input = document.createElement('input')
      input.style.position = 'fixed'
      document.body.append(input)
      input.focus()
    })
    await resize([844, 230])
    await page.waitForTimeout(200)
    expect(await isColumn(page)).toBe(false)
  })

  test('the bars of the browser do not change the layout', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page)
    const { resize } = await open(mount, page, [900, 540])
    await expectSettled(page)
    expect(await isColumn(page)).toBe(false)
    // Around the height from which a window is low
    for (const height of [480, 540, 490, 540]) {
      await resize([900, height])
      await page.waitForTimeout(150)
      expect(await isColumn(page), `a grid at ${height}`).toBe(false)
    }
    await resize([900, 400])
    await expect.poll(() => isColumn(page)).toBe(true)
    for (const height of [480, 400, 500, 440]) {
      await resize([900, height])
      await page.waitForTimeout(150)
      expect(await isColumn(page), `a column at ${height}`).toBe(true)
    }
    await resize([900, 700])
    await expect.poll(() => isColumn(page)).toBe(false)
  })

  test('the grid is never seen before the column, nor when the phone is turned', async ({
    mount,
    page,
  }) => {
    await watchLayouts(page)
    await page.reload()
    await mockDashboardWebService(page)
    const { resize } = await open(mount, page, [844, 390])
    const canvas = page.locator('canvas.maplibregl-canvas')
    await expect(canvas).toHaveCount(1)
    await canvas.evaluate((element) => element.setAttribute('data-same', ''))
    for (const size of [
      [390, 844],
      [844, 390],
      [390, 844],
    ] as const) {
      await resize(size)
      await page.waitForTimeout(200)
      expect(await isColumn(page)).toBe(true)
    }
    // The map is still the same one
    await expect(canvas).toHaveCount(1)
    await expect(canvas).toHaveAttribute('data-same')
    expect(await getLayouts(page)).toEqual(['flex'])
  })

  test('the same panel is at the top after the phone is turned both ways', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page, { reportLines: 12 })
    const { resize } = await open(mount, page, [390, 844])
    await expectSettled(page)
    const start = (await getBoxes(page))[1].top + 20
    await scrollTo(page, start)
    await page.waitForTimeout(100)
    for (const size of [
      [844, 390],
      [390, 844],
    ] as const) {
      await resize(size)
      await expect.poll(async () => (await getBoxes(page))[1].top).toBe(-20)
    }
  })

  test('another dashboard is measured again and starts at its first panel', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page)
    const { component } = await open(mount, page, [844, 390])
    await expectSettled(page)
    await scrollTo(page, 250)
    await page.waitForTimeout(100)
    await component.update({
      map: true,
      density: 'touch',
      dashboardId: 'another-dashboard',
    })
    await expect.poll(() => getScroll(page)).toBe(0)
    expect(await isColumn(page)).toBe(true)
  })

  test('the place is the same after enlarging', async ({ mount, page }) => {
    await mockDashboardWebService(page, { charts: { charts: 1 } })
    const { component } = await open(mount, page, [844, 390])
    await expectSettled(page)
    expect(await isColumn(page)).toBe(true)
    for (const [index, top] of [
      [0, 40],
      [3, 700],
    ]) {
      await scrollTo(page, top)
      await page.waitForTimeout(100)
      const scroll = await getScroll(page)
      const enlarge = cards(page)
        .nth(index)
        .getByRole('button', { name: /^Enlarge / })
      expect(scroll).toBeGreaterThan(0)
      await enlarge.dispatchEvent('click')
      const large = component.locator('.dashboard-panel--enlarged')
      await expect(large).toHaveCount(1)
      const area = (await dashboard(page).boundingBox())!
      expect((await large.boundingBox())!.height).toBeCloseTo(area.height, 0)
      await component
        .getByRole('button', { name: /^Restore / })
        .dispatchEvent('click')
      await expect(large).toHaveCount(0)
      await expect.poll(() => getScroll(page)).toBe(scroll)
    }
  })

  test('a whole chart and the next panel are seen at once where they fit', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page, { charts: { charts: 1 } })
    await open(mount, page, [900, 490])
    await expectSettled(page)
    const chart = cards(page).first().locator('.chart-v5')
    await expect(chart).toHaveCount(1)
    await expectSettled(page)
    const area = (await dashboard(page).boundingBox())!
    const box = (await chart.boundingBox())!
    expect(box.height).toBeGreaterThanOrEqual(196)
    expect(box.y + box.height).toBeLessThanOrEqual(area.y + area.height)
    expect((await getBoxes(page))[1].top).toBeLessThanOrEqual(area.height - 16)
  })

  test('a chart with a legend of more rows is whole below its toolbar', async ({
    mount,
    page,
  }) => {
    await mockDashboardWebService(page, { charts: { charts: 1 } })
    await open(mount, page, [390, 460])
    await expectSettled(page)
    const chart = cards(page).first().locator('.chart-v5')
    await expect(chart).toHaveCount(1)
    await expectSettled(page)
    // Nothing of it scrolls in its panel, and it fits in the dashboard
    const area = (await dashboard(page).boundingBox())!
    const overflow = await chart.evaluate(
      ({ parentElement: view }) => view!.scrollHeight - view!.clientHeight,
    )
    expect(overflow).toBeLessThanOrEqual(1)
    expect((await chart.boundingBox())!.height).toBeLessThan(area.height)
  })

  for (const size of phones) {
    for (const charts of [1, 2]) {
      test(`the heights at ${size.join('x')} with ${charts} in the chart panel`, async ({
        mount,
        page,
      }) => {
        await mockDashboardWebService(page, {
          charts: { charts },
          reportLines: 12,
        })
        await open(mount, page, size)
        await expectSettled(page)
        const chart = cards(page).first().locator('.chart-v5').first()
        await expect(cards(page).first().locator('.chart-v5')).toHaveCount(
          charts,
        )
        const area = Math.round((await dashboard(page).boundingBox())!.height)

        // Below the toolbar a whole chart, and a piece of the next panel
        await expect
          .poll(async () => (await getBoxes(page))[0].height)
          .toBeGreaterThan(area)
        await expectSettled(page)
        const top = Math.round(
          (await chart.boundingBox())!.y -
            (await dashboard(page).boundingBox())!.y,
        )
        await scrollTo(page, top)
        const box = (await chart.boundingBox())!
        expect(box.height).toBeGreaterThanOrEqual(196)
        const plot = chart.locator('.chart-container')
        await expect
          .poll(async () => (await plot.boundingBox())!.height)
          .toBeGreaterThanOrEqual(160)
        expect((await getBoxes(page))[1].top).toBeLessThanOrEqual(area - 16)

        // A piece of the next panel under each of the others
        for (const index of [1, 2]) {
          const { top: from } = (await getBoxes(page))[index]
          await scrollTo(page, (await getScroll(page)) + from)
          const boxes = await getBoxes(page)
          expect(boxes[index].height).toBeGreaterThanOrEqual(200)
          expect(boxes[index].top).toBe(0)
          expect(boxes[index + 1].top).toBeLessThanOrEqual(area - 16)
        }
        // And the whole map, with its toolbar
        expect((await getBoxes(page))[3].height).toBeLessThanOrEqual(area)
      })
    }
  }
})
