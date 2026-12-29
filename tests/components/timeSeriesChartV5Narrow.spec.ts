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

for (const density of ['compact', 'touch']) {
  for (const width of [170, 200, 260]) {
    test(`a name never lies under the value, ${density} at ${width}px`, async ({
      mount,
      page,
    }) => {
      const items = await display(page, series)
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

test('a cut name ends with "…" and its entry says it in full', async ({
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
  const end = entry.locator('[data-legend-name] + span')
  await expect(end).toHaveCSS('text-overflow', 'ellipsis')
  expect(
    await end.evaluate((part) => part.scrollWidth > part.clientWidth),
  ).toBe(true)
  await entry.hover()
  await expect(page.locator('[data-name="ui-tooltip"]:visible')).toContainText(
    'Chloride Intake North Forecast',
  )
})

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
