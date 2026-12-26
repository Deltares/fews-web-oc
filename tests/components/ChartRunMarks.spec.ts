import { test, expect, type Locator } from '@playwright/test'

const story = 'charts/v5/ChartRunMarks/Marks'
const shots = process.env.RUN_LINE_SHOTS

/** Retries, as the time marker plugin draws new nodes when the plot changes */
async function boxOf(locator: Locator) {
  let box: Awaited<ReturnType<Locator['boundingBox']>> = null
  await expect
    .poll(async () => (box = await locator.boundingBox()))
    .not.toBeNull()
  return box!
}

test('marks T0 with a label above the plot and a dashed line inside the plot SVG', async ({
  mount,
}) => {
  const component = await mount(story)
  const plot = component.locator('.chart-container > svg')
  await expect(plot).toBeVisible()
  const mark = plot.locator('[data-time-marker]')
  const label = plot.locator('[data-time-marker-label]')
  await expect(mark).toHaveCount(1)
  await expect(label).toHaveText('T0')
  const dash = await mark
    .locator('line')
    .evaluate((el) => getComputedStyle(el).strokeDasharray)
  expect(dash).not.toBe('none')

  // T0 is inside the plot SVG with a resolved fallback colour for exported images
  const stroke = await mark.locator('line').getAttribute('stroke')
  expect(stroke).toMatch(/^var\(--fews-chart-time-marker-color,\s*.+\)$/)
  expect(stroke).not.toContain('var(--ui-on-surface)')

  // T0 is halfway the period of four days
  const chart = (await plot.boundingBox())!
  const line = await boxOf(mark.locator('line'))
  const x = line.x + line.width / 2
  expect(x).toBeGreaterThan(chart.x + chart.width * 0.4)
  expect(x).toBeLessThan(chart.x + chart.width * 0.6)
  expect(line.height).toBeGreaterThan(chart.height * 0.5)
  if (shots) await component.screenshot({ path: `${shots}/chart.png` })
})

test('marks each shown run and leaves out a T0 outside the period', async ({
  mount,
}) => {
  const component = await mount(story, { runs: 3 })
  const plot = component.locator('.chart-container > svg')
  const marks = plot.locator('[data-time-marker]')
  const labels = plot.locator('[data-time-marker-label]')
  await expect(marks).toHaveCount(2)
  await expect(labels).toHaveText(['T0', 'T0 [2]'])
  if (shots) await component.screenshot({ path: `${shots}/chart-two.png` })
})

test('keeps non-overlapping labels when two runs are close', async ({
  mount,
}) => {
  const component = await mount(story, { runs: 2, close: true })
  const plot = component.locator('.chart-container > svg')
  const marks = plot.locator('[data-time-marker]')
  const labels = plot.locator('[data-time-marker-label]')
  // Both runs keep their line, without a triangle
  await expect(marks).toHaveCount(2)
  await expect(marks.locator('line')).toHaveCount(2)
  await expect(marks.locator('polygon')).toHaveCount(0)
  // Both labels are shown, the newest run first, without touching
  await expect(labels).toHaveText(['T0', 'T0 [2]'])
  const [first, second] = await labels.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect()),
  )
  const separated =
    first.right <= second.left ||
    second.right <= first.left ||
    first.bottom <= second.top ||
    second.bottom <= first.top
  expect(separated).toBe(true)
  if (shots) await component.screenshot({ path: `${shots}/chart-close.png` })
})

test('follows the plot when the window changes size', async ({ mount }) => {
  const component = await mount(story, { width: '780px' })
  const marker = component.locator('.chart-container > svg [data-time-marker]')
  const line = marker.locator('line')
  const before = (await boxOf(line)).x
  await component
    .locator('.chart-v5')
    .evaluate((el) => ((el.parentElement as HTMLElement).style.width = '500px'))
  await expect.poll(async () => (await boxOf(line)).x).toBeLessThan(before - 50)
})

test('does not mark T0 in a vertical profile', async ({ mount }) => {
  const component = await mount(story, { verticalProfile: true })
  await expect(component.locator('.chart-container > svg')).toBeVisible()
  await expect(
    component.locator('.chart-container > svg [data-time-marker]'),
  ).toHaveCount(0)
})

test('the dark theme draws T0 in the muted text colour', async ({ mount }) => {
  const component = await mount(story, { theme: 'dark' })
  const plot = component.locator('.chart-container > svg')
  const mark = plot.locator('[data-time-marker]')
  const muted = 'rgba(255, 255, 255, 0.7)'
  // Retried, as the plugin draws new nodes when the plot changes
  await expect(mark.locator('line')).toHaveCSS('stroke', muted)
  await expect(plot.locator('[data-time-marker-label]')).toHaveCSS(
    'fill',
    muted,
  )
  if (shots) await component.screenshot({ path: `${shots}/chart-dark.png` })
})

for (const width of ['780px', '1240px']) {
  for (const apart of [6, 12]) {
    test(`each T0 label is nearest to its own marker and clear of lines, runs ${apart} h apart at ${width}`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: 1300, height: 720 })
      const problems: string[] = []
      let previousNow = Number.NaN
      for (let nowHours = 0; nowHours <= 12; nowHours++) {
        const component = await mount(story, {
          runs: 2,
          apart,
          nowHours,
          width,
        })
        const plot = component.locator('.chart-container > svg')
        await expect(plot.locator('[data-current-time-label]')).toBeVisible()
        await expect(plot.locator('[data-time-marker]')).toHaveCount(2)
        // The newest run always keeps its label
        await expect(
          plot.locator('[data-time-marker-label="run-1"]'),
        ).toHaveCount(1)
        // Wait until the chart has moved to this time, and then a few frames:
        // the first one places the labels before that of Now is known
        const nowLine = plot.locator('[data-current-time-line]')
        await expect
          .poll(async () => (await boxOf(nowLine)).x)
          .not.toBe(previousNow)
        previousNow = (await boxOf(nowLine)).x
        await plot.evaluate(async () => {
          for (let frame = 0; frame < 5; frame++) {
            await new Promise(requestAnimationFrame)
          }
        })
        const found = await plot.evaluate((svg) => {
          const rect = (element: Element) => element.getBoundingClientRect()
          // Shortest distance between two boxes, 0 when they touch
          const distance = (a: DOMRect, b: DOMRect) =>
            Math.hypot(
              Math.max(0, a.left - b.right, b.left - a.right),
              Math.max(0, a.top - b.bottom, b.top - a.bottom),
            )
          const markers = [...svg.querySelectorAll('[data-time-marker]')].map(
            (mark) => ({
              id: mark.getAttribute('data-time-marker'),
              parts: [...mark.querySelectorAll('line')].map(rect),
            }),
          )
          const markerLines = [
            ...svg.querySelectorAll('[data-time-marker] line'),
          ].map(rect)
          const nowLine = rect(svg.querySelector('[data-current-time-line]')!)
          const crosses = (line: DOMRect, box: DOMRect) =>
            line.x > box.left &&
            line.x < box.right &&
            line.top < box.bottom &&
            line.bottom > box.top
          return [...svg.querySelectorAll('[data-time-marker-label]')].flatMap(
            (label) => {
              const id = label.getAttribute('data-time-marker-label')
              const box = rect(label)
              const nearest = markers
                .map((marker) => ({
                  id: marker.id,
                  distance: Math.min(
                    ...marker.parts.map((part) => distance(box, part)),
                  ),
                }))
                .sort((a, b) => a.distance - b.distance)[0]
              return [
                ...(nearest.id === id ? [] : [`${id} nearer to ${nearest.id}`]),
                ...(markerLines.some((line) => crosses(line, box))
                  ? [`${id} crossed by a marker line`]
                  : []),
                ...(crosses(nowLine, box) ? [`${id} crossed by Now`] : []),
              ]
            },
          )
        })
        problems.push(...found.map((text) => `${text}, now ${nowHours} h`))
      }
      expect(problems).toEqual([])
    })
  }
}

// The widths and times at which the Now line used to strike T0 through
for (const [width, hours] of [
  ['460px', [6, 7, 8]],
  ['600px', [4, 5]],
] as const) {
  test(`on a narrow plot of ${width} Now keeps off the T0 label and dates stay apart`, async ({
    mount,
  }) => {
    for (const nowHours of hours) {
      const component = await mount(story, {
        runs: 2,
        apart: 6,
        nowHours,
        width,
      })
      const plot = component.locator('.chart-container > svg')
      await expect(plot.locator('[data-current-time-label]')).toBeVisible()
      // T0 of the newest run is left out when it has no room between the lines.
      // Retried, as the labels are placed again once that of Now is known
      await expect
        .poll(
          () =>
            plot.evaluate((svg) => {
              const now = svg
                .querySelector('[data-current-time-line]')!
                .getBoundingClientRect()
              return [...svg.querySelectorAll('[data-time-marker-label]')]
                .filter((label) => {
                  const box = label.getBoundingClientRect()
                  return (
                    now.x > box.left &&
                    now.x < box.right &&
                    now.top < box.bottom &&
                    now.bottom > box.top
                  )
                })
                .map((label) => label.textContent)
            }),
          { message: `struck through, now ${nowHours} h` },
        )
        .toEqual([])
      // Room between the dates under the plot, at least the 8 px of the library
      const gaps = await plot.evaluate((svg) => {
        const bottom = svg
          .querySelector('[data-layer="grid"]')!
          .getBoundingClientRect().bottom
        const boxes = [...svg.querySelectorAll('[data-axis-ticks] text')]
          .filter((text) => text.textContent)
          .map((text) => text.getBoundingClientRect())
          .filter((box) => box.top >= bottom - 1)
          .sort((a, b) => a.left - b.left)
        return boxes.slice(1).map((box, i) => box.left - boxes[i].right)
      })
      expect(gaps.length).toBeGreaterThan(0)
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(8)
    }
  })
}

for (const width of ['390px', '600px', '900px']) {
  test(`the legend on the plot does not lie partly over T0 at ${width}`, async ({
    mount,
  }) => {
    const problems: string[] = []
    let shown = 0
    // A list, and a button in a chart with many series and in a low chart
    for (const [height, seriesCount] of [
      ['420px', 2],
      ['420px', 14],
      ['190px', 5],
    ] as const) {
      for (const nowHours of [undefined, 2]) {
        for (const t0Hours of [2, 6, 12, 48]) {
          const component = await mount(story, {
            legend: 'upper left',
            width,
            height,
            seriesCount,
            nowHours,
            t0Hours,
            // The values of many series leave no room beside the line
            selectedHours: seriesCount === 2 ? 3 : undefined,
          })
          await expect(component.locator('[data-time-marker]')).toHaveCount(1)
          await expect(component.locator('.chart-legend')).toBeVisible()
          const found = await component.evaluate(async (root) => {
            for (let frame = 0; frame < 5; frame++) {
              await new Promise(requestAnimationFrame)
            }
            const boxesOf = (selector: string) =>
              [...root.querySelectorAll(selector)].map((element) =>
                element.getBoundingClientRect(),
              )
            const element = root.querySelector('[data-time-marker-label]')
            // Left out between the axis and Now
            if (!element) return { isShown: false, problems: [] }
            const label = element.getBoundingClientRect()
            const [line] = boxesOf('[data-time-marker] line')
            const isOver = (box: DOMRect) =>
              label.left < box.right &&
              box.left < label.right &&
              label.top < box.bottom &&
              box.top < label.bottom
            const isOverLegend = boxesOf('.chart-legend').some(isOver)
            if (element.getAttribute('visibility') === 'hidden') {
              const problems = isOverLegend ? [] : ['hidden without a reason']
              return { isShown: false, problems }
            }
            const problems = [
              ...(isOverLegend ? ['legend'] : []),
              ...(boxesOf(
                '[data-current-time-label], [data-cross-section-entry]',
              ).some(isOver)
                ? ['another label']
                : []),
              ...(Math.max(line.x - label.right, label.left - line.x) > 8
                ? ['far from its line']
                : []),
            ]
            return { isShown: true, problems }
          })
          if (found.isShown) shown++
          problems.push(
            ...found.problems.map(
              (text) =>
                `${text}: ${height}, ${seriesCount} series, now ${nowHours}, T0 at ${t0Hours} h`,
            ),
          )
          if (shots && t0Hours === 6) {
            await component.screenshot({
              path: `${shots}/T0-${width}-${height}-${seriesCount}-${nowHours}.png`,
            })
          }
        }
      }
    }
    expect(problems).toEqual([])
    expect(shown).toBeGreaterThan(0)
  })
}
