import { expect, test, type Locator, type Page } from '@playwright/test'
import { display, story, type TestSeries } from './chartDisplayMocks'

/** A chart of a dashboard panel on a phone */
const narrow = { width: '200px', height: '320px' }
const SELECTED = '2026-12-23T12:00:00Z'

/** Below the shared title each name is a place and a kind, e.g. "Pier Forecast" */
const series: TestSeries[] = [
  'North Forecast',
  'South Forecast',
  'North Hindcast',
  'South Hindcast',
  'East Observed',
  'West Observed',
].map((kind) => ({ name: `Chloride Intake ${kind}`, unit: 'mg/l' }))

async function box(locator: Locator) {
  const result = await locator.boundingBox()
  if (!result) throw new Error('The element has no box')
  return result
}

/** Each entry with values: where its name is cut, and its value */
const readEntries = (page: Page) =>
  page.locator('.chart-legend button[data-legend-entry]').evaluateAll((all) =>
    all.map((entry) => {
      const value = entry.querySelector('[data-legend-value]')!
      const name = entry.querySelector('[data-legend-name]')!
      // The start of the name and, if it has one, its end
      const parts = [...name.parentElement!.children]
      return {
        width: entry.getBoundingClientRect().width,
        right: entry.getBoundingClientRect().right,
        valueLeft: value.getBoundingClientRect().left,
        valueRight: value.getBoundingClientRect().right,
        nameRight: Math.max(
          ...parts.map((part) => part.getBoundingClientRect().right),
        ),
      }
    }),
  )

/**
 * Names with a long end and wide values, which do not fit beside each other
 * even at 260px
 */
const longEnds: TestSeries[] = [
  'North gauge Extrapolation-Series',
  'South gauge Extrapolation-Series',
  'North gauge Interpolation-Series',
  'South gauge Interpolation-Series',
  'East gauge Assimilation-Series',
  'West gauge Assimilation-Series',
].map((kind) => ({
  name: `Chloride Intake ${kind}`,
  unit: 'mg/l',
  scale: 10_000,
}))

for (const density of ['compact', 'touch']) {
  for (const width of [170, 200, 260]) {
    test(`a name never lies under the value, ${density} at ${width}px`, async ({
      mount,
      page,
    }) => {
      const items = await display(page, width === 260 ? longEnds : series)
      const props = { items, ...narrow, width: `${width}px`, density }
      const component = await mount(story, {
        ...props,
        canMaximize: true,
        selected: SELECTED,
      })
      await expect(page.locator('[data-legend-value]').first()).toBeVisible()
      await expect
        .poll(async () =>
          (await readEntries(page)).every(
            (entry) =>
              entry.nameRight <= entry.valueLeft + 0.5 &&
              entry.valueRight <= entry.right + 0.5,
          ),
        )
        .toBe(true)
      const widths = (await readEntries(page)).map((entry) => entry.width)
      // At another time the entries keep their width
      await component.update({
        ...props,
        canMaximize: true,
        selected: '2026-12-25T03:00:00Z',
      })
      await page.waitForTimeout(100)
      expect((await readEntries(page)).map((entry) => entry.width)).toEqual(
        widths,
      )
    })
  }
}

test('a cut name keeps its start, and its entry says it in full', async ({
  mount,
  page,
}) => {
  const items = await display(page, series)
  await mount(story, {
    items,
    ...narrow,
    width: '150px',
    density: 'touch',
    selected: SELECTED,
  })
  const entry = page.locator('.chart-legend button[data-legend-entry]').first()
  await expect(entry).toHaveAccessibleName(/^Chloride Intake North Forecast/)
  const name = entry.locator('[data-legend-name]')
  await expect(name).toHaveText('North Forecast')
  await expect(name).toHaveCSS('text-overflow', 'ellipsis')
  expect(
    await name.evaluate((part) => part.scrollWidth > part.clientWidth),
  ).toBe(true)
  await entry.hover()
  await expect(page.locator('[data-name="ui-tooltip"]:visible')).toContainText(
    'Chloride Intake North Forecast',
  )
})

/** How many letters of each name can be read, before the "…" */
const readLetters = (page: Page) =>
  page.locator('.chart-legend button [data-legend-name]').evaluateAll((names) =>
    names.map((name) => {
      const range = document.createRange()
      const text = name.firstChild!
      range.setStart(text, 0)
      range.setEnd(text, 2)
      const context = document.createElement('canvas').getContext('2d')!
      context.font = getComputedStyle(name).font
      const room =
        name.getBoundingClientRect().right - range.getBoundingClientRect().right
      const isCut = name.scrollWidth > name.clientWidth
      return {
        start: text.textContent!.slice(0, 2),
        isReadable:
          room >= (isCut ? context.measureText('…').width - 0.5 : -0.5),
      }
    }),
  )

test('names whose end does not fit keep their start', async ({
  mount,
  page,
}) => {
  const items = await display(page, [series[0], series[1], series[4]])
  await mount(story, {
    items,
    ...narrow,
    height: '340px',
    density: 'touch',
    selected: SELECTED,
  })
  await expect
    .poll(() => readLetters(page))
    .toEqual([
      { start: 'No', isReadable: true },
      { start: 'So', isReadable: true },
    ])
})

for (const density of ['compact', 'touch']) {
  for (const width of [170, 200, 260]) {
    test(`the legend takes two rows at most, ${density} at ${width}px`, async ({
      mount,
      page,
    }) => {
      const items = await display(page, series)
      await mount(story, {
        items,
        ...narrow,
        width: `${width}px`,
        density,
        canMaximize: true,
        selected: SELECTED,
      })
      const more = page.getByRole('button', { name: /series$|^\+\d/ })
      await expect(more).toBeVisible()
      const rows = () =>
        page
          .locator('.chart-legend [role="toolbar"] button')
          .evaluateAll(
            (all) =>
              new Set(all.map((button) => button.getBoundingClientRect().top))
                .size,
          )
      await expect.poll(rows).toBeLessThanOrEqual(2)
    })
  }
}

const titleText = 'Water quality indices of the intake (mg/l)'

/**
 * The title of the value axis against the buttons and the chart, read at
 * once: the plot draws a new title when it changes
 */
const readTitle = (page: Page) =>
  page.evaluate(() => {
    const title = document.querySelector(
      '[data-scale][data-position="left"] > g > text[text-anchor="start"]',
    )
    if (!title) return { text: '', covered: 0, fits: false }
    const box = title.getBoundingClientRect()
    const chart = title.closest('svg')!.getBoundingClientRect()
    const covered = [
      ...document.querySelectorAll('.chart-corner-actions button'),
    ]
      .map((button) => button.getBoundingClientRect())
      .filter(
        (button) =>
          button.top < box.bottom - 1 &&
          button.bottom > box.top + 1 &&
          button.left < box.right &&
          button.right > box.left,
      )
    return {
      text: title.textContent!,
      covered: covered.length,
      fits: box.right <= chart.right + 0.5,
    }
  })

for (const density of ['compact', 'touch']) {
  test(`an axis title ends before the corner buttons, ${density}`, async ({
    mount,
    page,
  }) => {
    const items = await display(page, series.slice(0, 1), titleText)
    const props = {
      items,
      height: '320px',
      density,
      canMaximize: true,
      imageActions: true,
    }
    const component = await mount(story, { ...props, width: '260px' })
    await expect
      .poll(async () => {
        const { text, covered, fits } = await readTitle(page)
        return [/^.+… \(mg\/l\)$/.test(text), covered, fits]
      })
      .toEqual([true, 0, true])
    // Whole again when there is room
    await component.update({ ...props, width: '700px' })
    await expect.poll(async () => (await readTitle(page)).text).toBe(titleText)
    await component.update({ ...props, width: '300px' })
    await expect
      .poll(async () => (await readTitle(page)).text)
      .toMatch(/… \(mg\/l\)$/)
  })
}

/** Both axis titles against each other and the chart, read at once */
const readTitles = (page: Page) =>
  page.evaluate(() => {
    const [left, right] = ['left', 'right'].map((side) =>
      document.querySelector(
        `[data-scale][data-position="${side}"] > g > text:not([transform])`,
      ),
    )
    if (!left || !right) {
      return { left: '', right: '', apart: false, width: 0 }
    }
    const [a, b] = [left, right].map((title) => title.getBoundingClientRect())
    const chart = left.closest('svg')!.getBoundingClientRect()
    return {
      left: left.textContent!,
      right: right.textContent!,
      width: chart.width,
      apart:
        a.right <= b.left &&
        a.left >= chart.left - 0.5 &&
        b.right <= chart.right + 0.5,
    }
  })

test('two value axes share the row of their titles', async ({
  mount,
  page,
}) => {
  const leftTitle = 'Water level above datum (m NAP)'
  const rightTitle = 'Salt (mg/l)'
  const items = await display(
    page,
    [series[0], { ...series[1], rightAxis: rightTitle }],
    leftTitle,
  )
  const props = { items, height: '320px', canMaximize: true }
  const component = await mount(story, { ...props, width: '700px' })
  await expect
    .poll(() => readTitles(page))
    .toMatchObject({ left: leftTitle, right: rightTitle, apart: true })
  for (const width of [160, 260, 320, 400]) {
    await component.update({ ...props, width: `${width}px` })
    // Not the titles of the previous width
    await expect.poll(async () => (await readTitles(page)).width).toBe(width)
    await expect
      .poll(async () => {
        const { left, right, apart } = await readTitles(page)
        // The short one leaves its room to the long one, when that is enough
        const isWhole = right === rightTitle || width < 260
        return [
          apart,
          left.endsWith('(m NAP)'),
          right.endsWith('(mg/l)'),
          isWhole,
        ]
      })
      .toEqual([true, true, true, true])
  }
  await component.update({ ...props, width: '700px' })
  await expect
    .poll(() => readTitles(page))
    .toMatchObject({ left: leftTitle, right: rightTitle, apart: true })
})

const chosenTime = (page: Page) => page.locator('[data-cross-section-value]')

test('the chosen time has no year in a plot too narrow for it', async ({
  mount,
  page,
}) => {
  const items = await display(page, series.slice(0, 1))
  const props = { items, height: '320px', selected: SELECTED }
  const component = await mount(story, { ...props, width: '200px' })
  await expect(chosenTime(page)).toHaveText(/^23 Dec, 12:00$/)
  const inside = async () => {
    const label = await box(
      page.locator(
        '[data-cross-section-callout] > [data-cross-section-hitbox]',
      ),
    )
    const chart = await box(page.locator('.chart-container > svg'))
    return (
      label.x >= chart.x - 0.5 &&
      label.x + label.width <= chart.x + chart.width + 0.5
    )
  }
  expect(await inside()).toBe(true)

  await component.update({ ...props, width: '600px' })
  await expect(chosenTime(page)).toHaveText(/^23 Dec 2026, 12:00$/)
  await component.update({ ...props, width: '200px' })
  await expect(chosenTime(page)).toHaveText(/^23 Dec, 12:00$/)

  // A date without its year is not clear in a long period
  await component.update({
    ...props,
    width: '200px',
    period: ['2026-01-01T00:00:00Z', '2026-12-27T00:00:00Z'],
  })
  await expect(chosenTime(page)).toHaveText(/^23 Dec 2026, 12:00$/)
})
