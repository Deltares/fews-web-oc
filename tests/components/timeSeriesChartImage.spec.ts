import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'

const story = 'charts/v5/TimeSeriesChartV5/ImageExport'

const actionsButton = (component: Locator) =>
  component.getByRole('button', { name: /^More actions for / }).first()
const menuItem = (page: Page, name: string) =>
  page.getByRole('menuitem', { name })

/** The policy of a deployment, as far as it concerns an image */
async function restrict(page: Page) {
  await page.evaluate(() => {
    const violations: string[] = []
    Object.assign(window, { violations })
    document.addEventListener('securitypolicyviolation', (event) =>
      violations.push(`${event.violatedDirective} ${event.blockedURI}`),
    )
    const meta = document.createElement('meta')
    meta.httpEquiv = 'Content-Security-Policy'
    meta.content =
      "style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'"
    document.head.append(meta)
  })
}

/** Keeps the SVG that the image is drawn from, to read its texts */
async function recordSvg(page: Page) {
  await page.evaluate(() => {
    const create = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (object: Blob) => {
      if (object.type.startsWith('image/svg')) {
        void object.text().then((svg) => Object.assign(window, { svg }))
      }
      return create(object)
    }
  })
}

const imageText = (page: Page) =>
  page.evaluate(() => {
    const { svg } = window as unknown as { svg?: string }
    if (!svg) return ''
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml')
    return Array.from(root.querySelectorAll('text'), (text) => text.textContent)
      .join(' ')
      .replaceAll(/\s+/g, ' ')
  })

async function save(page: Page, component: Locator) {
  await actionsButton(component).click()
  const download = page.waitForEvent('download')
  await menuItem(page, 'Save as PNG').click()
  const file = await download
  const data = await readFile(await file.path())
  return { name: file.suggestedFilename(), data }
}

/** Width and height from the header of a PNG */
const size = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)]

async function openStory(
  mount: (story: string, props?: object) => Promise<Locator>,
  props: object = {},
) {
  const component = await mount(story, props)
  await expect(component.locator('svg.fews-chart').first()).toBeVisible()
  return component
}

test('a chart is saved as a PNG named after its title and T0', async ({
  mount,
  page,
}) => {
  const component = await openStory(mount)
  await restrict(page)

  const { name, data } = await save(page, component)

  expect(name).toMatch(/^Water level at the Example canal 2026-12-\d\d \d{4}/)
  expect(data.subarray(1, 4).toString()).toBe('PNG')
  const [width, height] = size(data)
  expect(width).toBeGreaterThanOrEqual(1280)
  expect(height).toBeGreaterThan(600)
  expect(
    await page.evaluate(
      () => (window as unknown as { violations: string[] }).violations,
    ),
  ).toEqual([])
})

test('many series give a wide image with a shortened legend', async ({
  mount,
  page,
}) => {
  const component = await openStory(mount, { count: 50, width: '320px' })
  await recordSvg(page)

  const { data } = await save(page, component)

  expect(size(data)[0]).toBeGreaterThanOrEqual(2400)
  await expect.poll(() => imageText(page)).toContain('+ 10 more series')
})

test('runs are numbered when observed series are in the chart', async ({
  mount,
  page,
}) => {
  const component = await openStory(mount, { observed: true })
  await recordSvg(page)

  await save(page, component)

  await expect.poll(() => imageText(page)).toContain('Run [1]: Example coastal')
  expect(await imageText(page)).not.toContain('Run: ')
})

test('the series of stacked bars are part of their runs', async ({
  mount,
  page,
}) => {
  const component = await openStory(mount, {
    count: 3,
    runCount: 2,
    stacked: true,
  })
  await recordSvg(page)

  await save(page, component)

  await expect.poll(() => imageText(page)).toContain('Run [1]: Example coastal')
  expect(await imageText(page)).toContain('Run [2]: Example river')
})

test('a copied chart is on the clipboard as a PNG, with a message', async ({
  mount,
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const component = await openStory(mount)

  await actionsButton(component).click()
  await menuItem(page, 'Copy image').click()

  // The title of the toast; a screen reader is told the same text elsewhere
  await expect(
    page.locator('[data-slot="toast-title"]').getByText('Image copied'),
  ).toBeVisible()
  const types = await page.evaluate(async () =>
    (await navigator.clipboard.read()).flatMap((item) => [...item.types]),
  )
  expect(types).toContain('image/png')
})

for (const [error, message] of [
  ['NotAllowedError', 'did not allow access to the clipboard'],
  ['DataError', 'The image could not be copied.'],
]) {
  test(`a copy that fails with ${error} says what to do`, async ({
    mount,
    page,
  }) => {
    const component = await openStory(mount)
    await page.evaluate((name) => {
      navigator.clipboard.write = () =>
        Promise.reject(new DOMException('Failed', name))
    }, error)

    await actionsButton(component).click()
    await menuItem(page, 'Copy image').click()

    await expect(page.getByText(message)).toBeVisible()
  })
}

test('an image that is too large says so', async ({ mount, page }) => {
  const component = await openStory(mount)
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.toBlob = (callback) => callback(null)
  })

  await actionsButton(component).click()
  await menuItem(page, 'Save as PNG').click()

  await expect(page.getByText('too large for this browser')).toBeVisible()
})

test('while an image is made neither action can be used', async ({
  mount,
  page,
}) => {
  const component = await openStory(mount)
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.toBlob = () => {}
  })

  await actionsButton(component).click()
  await menuItem(page, 'Save as PNG').click()
  await actionsButton(component).click()

  await expect(menuItem(page, 'Save as PNG')).toBeDisabled()
  await expect(menuItem(page, 'Copy image')).toBeDisabled()
})

test('without a clipboard for images there is no action to copy', async ({
  mount,
  page,
}) => {
  await page.addInitScript(() => {
    Object.assign(window, { ClipboardItem: undefined })
  })
  const component = await openStory(mount)

  await actionsButton(component).click()

  await expect(menuItem(page, 'Save as PNG')).toBeVisible()
  await expect(menuItem(page, 'Copy image')).toHaveCount(0)
})

test('a chart with a message has no image actions', async ({ mount }) => {
  const component = await mount(story, { failed: true })

  await expect(component.getByText('Loading failed.')).toBeVisible()
  await expect(
    component.getByRole('button', { name: /^More actions for / }),
  ).toHaveCount(0)
})

/** What the buttons of a chart cover: texts of the plot, legend, reset zoom */
const covered = (component: Locator) =>
  component.locator('.chart-v5').evaluateAll((charts) =>
    charts.flatMap((chart) => {
      const buttons = chart.querySelectorAll('.chart-corner-actions button')
      const others = chart.querySelectorAll(
        'svg.fews-chart text, button:not(.chart-corner-actions button)',
      )
      return Array.from(buttons).flatMap((button) => {
        const a = button.getBoundingClientRect()
        return Array.from(others).flatMap((other) => {
          const b = other.getBoundingClientRect()
          const overlaps =
            b.width > 0 &&
            Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
          return overlaps
            ? [`${button.getAttribute('aria-label')}: ${other.textContent}`]
            : []
        })
      })
    }),
  )

for (const placement of [
  'above chart',
  'under chart',
  'upper left',
  'upper right',
  'lower right',
]) {
  test(`the buttons cover nothing with the legend ${placement}`, async ({
    mount,
  }) => {
    for (const rightAxis of [false, true]) {
      for (const charts of [1, 2]) {
        for (const t0BeforeEnd of [90, 6]) {
          const component = await openStory(mount, {
            placement,
            rightAxis,
            charts,
            t0BeforeEnd,
            zoomed: true,
          })
          const reset = component.getByRole('button', { name: /Reset zoom/ })
          await expect(reset.first()).toBeVisible()
          await expect(actionsButton(component)).toBeVisible()
          await expect
            .poll(() => covered(component), {
              message: `right axis ${rightAxis}, ${charts}, T0 ${t0BeforeEnd}`,
            })
            .toEqual([])
        }
      }
    }
  })
}

/** What of the legend, the buttons in the corner and reset zoom overlaps */
const overlapping = (component: Locator) =>
  component.locator('.chart-v5').evaluate((chart) => {
    const parts = {
      legend: '.chart-legend [data-legend-entry], .chart-legend-title span',
      more: '[data-legend-more]',
      corner: '.chart-corner-actions button',
      reset: '.chart-reset-zoom',
    }
    const all = Object.entries(parts).flatMap(([part, selector]) =>
      Array.from(chart.querySelectorAll(selector))
        .filter((element) => !element.closest('[aria-hidden="true"]'))
        .map((element) => ({ part, box: element.getBoundingClientRect() })),
    )
    return all.flatMap(({ part, box: a }, index) =>
      all
        .slice(index + 1)
        .flatMap(({ part: other, box: b }) =>
          part !== other &&
          Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
            ? [`${part} and ${other}`]
            : [],
        ),
    )
  })

for (const placement of [
  'above chart',
  'under chart',
  'upper left',
  'upper right',
  'lower left',
  'lower right',
]) {
  test(`legend, buttons and reset zoom are clear of each other on a small chart, ${placement}`, async ({
    mount,
  }) => {
    for (const [width, height] of [
      ['780px', 460],
      ['780px', 230],
      ['320px', 460],
      ['320px', 230],
    ]) {
      for (const rightAxis of [false, true]) {
        const component = await openStory(mount, {
          placement,
          width,
          height,
          rightAxis,
          count: 8,
          zoomed: true,
          maximizable: true,
        })
        await expect(
          component.getByRole('button', { name: /Reset zoom/ }),
        ).toBeVisible()
        await expect(component.locator('[data-legend-more]')).toBeVisible()
        await expect(actionsButton(component)).toBeVisible()
        const message = `${width}, ${height}px, right axis ${rightAxis}`
        await expect.poll(() => overlapping(component), { message }).toEqual([])
      }
    }
  })
}

test('the buttons above a right axis cost little height', async ({ mount }) => {
  const top = async (rightAxis: boolean) => {
    const component = await openStory(mount, {
      rightAxis,
      placement: 'upper right',
      maximizable: true,
    })
    const chart = await component.locator('svg.fews-chart').boundingBox()
    const plot = component.locator('svg.fews-chart > rect:not([data-layer])')
    return (await plot.boundingBox())!.y - chart!.y
  }
  const without = await top(false)
  await expect.poll(() => top(true)).toBeLessThanOrEqual(without + 22)
})

test('the values are in the image once: at the lines or in its legend', async ({
  mount,
  page,
}) => {
  const value = String.raw`-?\d+\.\d+`
  for (const [height, isSmall] of [
    [460, false],
    [230, true],
  ] as const) {
    const component = await openStory(mount, { height, count: 3 })
    // On screen the names are shortened below a title; one is hidden
    const entries = component.locator('.chart-legend [data-legend-entry]')
    await entries.nth(1).click()
    await expect(entries.nth(1)).toHaveAttribute('aria-pressed', 'false')
    const valueLabels = component.locator('[data-cross-section-label]')
    await expect(valueLabels).toHaveCount(isSmall ? 0 : 2)
    const labels = await valueLabels.allTextContents()
    await page.evaluate(() => Object.assign(window, { svg: undefined }))
    await recordSvg(page)

    await save(page, component)

    await expect.poll(() => imageText(page)).toContain('forecast 1')
    const text = await imageText(page)
    expect(text).toMatch(/water level \[1\] forecast 3/)
    expect(text).not.toContain('forecast 2')
    expect(text).not.toContain('+')
    const inLegend = text.match(new RegExp(`forecast \\d: ${value} m`, 'g'))
    expect(inLegend ?? []).toHaveLength(isSmall ? 2 : 0)
    // Those at the lines are the same as on screen
    for (const label of labels) expect(text).toContain(` ${label} `)
  }
})

test.describe('a vertical profile', () => {
  test.use({ timezoneId: 'UTC' })

  test('says which time it shows, also in the file name', async ({
    mount,
    page,
  }) => {
    await page.route('**/test-fews/**', (route) =>
      route.fulfill({
        json: {
          version: '1.34',
          timeZone: '0.0',
          timeSeries: [
            {
              header: {
                type: 'instantaneous',
                moduleInstanceId: 'Lake',
                locationId: 'lake',
                stationName: 'Example Lake',
                parameterId: 'T',
                units: 'degC',
                missVal: '-999',
                startDate: { date: '2026-12-24', time: '00:00:00' },
                endDate: { date: '2026-12-24', time: '02:00:00' },
              },
              domains: [
                {
                  domainAxisValues: [
                    { parameterId: 'depth', values: [['1'], ['2'], ['3']] },
                  ],
                  events: ['00', '01', '02'].map((hour) => ({
                    date: '2026-12-24',
                    time: `${hour}:00:00`,
                    flag: '0',
                    values: [['4'], ['5'], ['6']],
                  })),
                },
              ],
            },
          ],
        },
      }),
    )
    const component = await mount('timeseries/TimeSeriesComponent/Profile')
    // The values of the profile are drawn
    await expect(
      component.locator('svg.fews-chart').getByText('degC'),
    ).toHaveCount(0)
    await expect(
      component.locator('svg.fews-chart text', { hasText: /^3\.0$/ }),
    ).toBeVisible()
    await recordSvg(page)

    const { name } = await save(page, component)
    await page.waitForTimeout(500)

    expect(name).toBe('Temperature profile 2026-12-24 0100.png')
    await expect
      .poll(() => imageText(page))
      .toMatch(/Time: 24 Dec 2026(,| at) 01:00 UTC/)
  })
})
