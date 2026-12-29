import { test, expect, type Page } from '@playwright/test'

const story = 'charts/v5/TimeSeriesChartV5/NowAndEnded'

/** The pill of the chosen time and the labels of the time axis */
function measure(page: Page) {
  return page
    .locator('.chart-container')
    .first()
    .evaluate((container) => {
      const pill = container.querySelector('[data-cross-section-hitbox]')!
      const pillBox = pill.getBoundingClientRect()
      const area = container.getBoundingClientRect()
      const labels = [
        ...container.querySelectorAll(
          '[data-position=bottom] [data-axis-ticks] text',
        ),
      ].map((label) => {
        const box = label.getBoundingClientRect()
        return {
          text: label.textContent,
          isHidden: label.getAttribute('visibility') === 'hidden',
          isUnderPill:
            box.left < pillBox.right &&
            box.right > pillBox.left &&
            box.top < pillBox.bottom &&
            box.bottom > pillBox.top,
          isCut: box.bottom > area.bottom,
        }
      })
      return {
        count: labels.length,
        hidden: labels.filter((l) => l.isHidden).map((l) => l.text),
        covered: labels
          .filter((l) => l.isUnderPill && !l.isHidden)
          .map((l) => l.text),
        cut: labels.filter((l) => l.isCut).map((l) => l.text),
        pill: pill.parentElement!.textContent!.trim(),
        isPillOnChart: pillBox.bottom <= area.bottom,
      }
    })
}

async function expectBothReadable(page: Page) {
  await expect(async () => {
    const { count, hidden, covered, cut, pill, isPillOnChart } =
      await measure(page)
    expect(count).toBeGreaterThan(1)
    expect(hidden).toEqual([])
    expect(covered).toEqual([])
    expect(cut).toEqual([])
    expect(pill).toContain('2026')
    expect(isPillOnChart).toBe(true)
  }).toPass({ timeout: 5000 })
}

for (const [name, props, viewport] of [
  ['a chart of a dashboard', { width: '420px', height: '290px' }],
  ['two charts in a panel', { width: '560px', secondChart: true }],
  // As low as two charts above each other in a panel on a laptop
  [
    'two low charts in a panel',
    { width: '420px', height: '540px', secondChart: true },
  ],
  ['a large chart', { width: '900px' }],
  [
    'a chart at 390 px',
    { width: '358px', height: '300px' },
    { width: 390, height: 844 },
  ],
  // The pill stays on the chart and moves off its line
  [
    'a chosen time near the end',
    { width: '420px', height: '300px', selectedOffsetHours: 46 },
  ],
] as const) {
  test(`the chosen time and the axis are readable, ${name}`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize(viewport ?? { width: 1000, height: 800 })
    await mount(story, props)
    await expectBothReadable(page)
  })
}

// Too low for a row of its own: the plot keeps its height
test('a low chart leaves out the labels below the chosen time', async ({
  mount,
  page,
}) => {
  await mount(story, { width: '420px', height: '200px' })
  await expect(page.locator('.chart-container.chart-time-row')).toHaveCount(0)
  await expect(async () => {
    const { hidden, covered } = await measure(page)
    expect(hidden.length).toBeGreaterThan(0)
    expect(covered).toEqual([])
  }).toPass({ timeout: 5000 })
})

test('a chart gets the row when it has the room', async ({ mount, page }) => {
  await mount(story, { width: '420px', height: '200px' })
  await expect(page.locator('.chart-container.chart-time-row')).toHaveCount(0)
  await mount(story, { width: '420px', height: '320px' })
  await expectBothReadable(page)
  await mount(story, { width: '420px', height: '200px' })
  await expect(page.locator('.chart-container.chart-time-row')).toHaveCount(0)
})

// Zoomed in the axis has hours, with the date on a second line
test('both lines of the labels stay on a zoomed chart', async ({
  mount,
  page,
}) => {
  await mount(story, {
    width: '560px',
    height: '320px',
    selectedOffsetHours: 24,
  })
  await expectBothReadable(page)
  const before = await measure(page)
  const box = (await page
    .locator('[data-cross-section-line]')
    .first()
    .boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x - 8, y)
  await page.mouse.down()
  await page.mouse.move(box.x + 40, y, { steps: 5 })
  await page.mouse.up()
  await expect
    .poll(async () => (await measure(page)).count)
    .not.toBe(before.count)
  await page.mouse.move(0, 0)
  await expectBothReadable(page)
})
