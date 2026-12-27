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

for (const placement of ['upper left', 'upper right']) {
  for (const width of ['390px', '600px', '900px']) {
    test(`with the legend at the ${placement} of ${width} Now is always named, and T0 when it has room`, async ({
      mount,
    }) => {
      const problems: string[] = []
      // A list, and a button in a chart with many series and in a low chart
      const charts = [
        { height: '420px', seriesCount: 2 },
        { height: '420px', seriesCount: 14 },
        { height: '190px', seriesCount: 5 },
      ]
      const times = [2, 8, 48, 88].flatMap((t0Hours) => [
        { t0Hours, runs: 1 },
        { t0Hours, runs: 1, nowHours: 2 },
        { t0Hours, runs: 1, nowHours: 6 },
        { t0Hours, runs: 2, nowHours: 6, apart: 6 },
      ])
      for (const chart of charts) {
        for (const time of times) {
          const component = await mount(story, {
            ...chart,
            ...time,
            legend: placement,
            width,
            // The values of many series leave no room beside the line
            selectedHours: chart.seriesCount === 2 ? 3 : undefined,
          })
          await expect(component.locator('.chart-legend')).toBeVisible()
          await expect(
            component.locator('[data-time-marker]').first(),
          ).toBeAttached()
          const found = await component.evaluate(async (root) => {
            for (let frame = 0; frame < 5; frame++) {
              await new Promise(requestAnimationFrame)
            }
            const isOver = (a: DOMRect, b: DOMRect) =>
              a.left < b.right &&
              b.left < a.right &&
              a.top < b.bottom &&
              b.top < a.bottom
            const legend = root
              .querySelector('.chart-legend')!
              .getBoundingClientRect()
            const values = [
              ...root.querySelectorAll('[data-cross-section-entry]'),
            ].map((value) => value.getBoundingClientRect())
            const labels = [
              ...root.querySelectorAll(
                '[data-current-time-label], [data-time-marker-label]',
              ),
            ].map((label) => {
              const box = label.getBoundingClientRect()
              return {
                text: label.textContent,
                isHidden: getComputedStyle(label).visibility === 'hidden',
                isOverLegend: isOver(box, legend),
                isOverValue: values.some((value) => isOver(box, value)),
              }
            })
            const x = (selector: string) =>
              root.querySelector(selector)?.getBoundingClientRect().x
            const t0 = x('[data-time-marker="run-1"] line')!
            const axis = x('svg.fews-chart > rect:not([data-layer])')!
            const now = x('[data-current-time-line]') || Infinity
            return {
              // Its text fits on one of the sides of its line
              hasRoomForT0: Math.max(t0 - axis, now - t0) >= 40,
              named: labels
                .filter(({ isHidden }) => !isHidden)
                .map(({ text }) => text),
              // Hidden if and only if the legend is over it, and clear of values
              wrong: labels
                .filter(
                  ({ isHidden, isOverLegend, isOverValue }) =>
                    isHidden !== isOverLegend || (!isHidden && isOverValue),
                )
                .map(({ text }) => text),
            }
          })
          const name = JSON.stringify({ ...chart, ...time })
          if (found.wrong.length > 0) problems.push(`${found.wrong}: ${name}`)
          if ('nowHours' in time && !found.named.includes('Now')) {
            problems.push(`no Now: ${name}`)
          }
          const isT0Named = found.named.some((text) => text?.startsWith('T0'))
          if (time.runs === 1 && isT0Named !== found.hasRoomForT0) {
            problems.push(`T0 named ${isT0Named}: ${name}`)
          }
        }
      }
      expect(problems).toEqual([])
    })
  }
}
