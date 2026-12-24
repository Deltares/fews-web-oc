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

test('marks T0 with a label at the top of the plot and a dotted line inside the plot SVG', async ({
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
  // Both runs keep their line and triangle
  await expect(marks).toHaveCount(2)
  await expect(marks.locator('line')).toHaveCount(2)
  await expect(marks.locator('polygon')).toHaveCount(2)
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
  await expect(marker).toBeVisible()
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

test('the dark theme draws the mark in the text colour', async ({ mount }) => {
  const component = await mount(story, { theme: 'dark' })
  const plot = component.locator('.chart-container > svg')
  const mark = plot.locator('[data-time-marker]')
  await expect(mark).toBeVisible()
  // Retried, as the plugin draws new nodes when the plot changes
  await expect(mark.locator('polygon')).toHaveCSS('fill', 'rgb(255, 255, 255)')
  if (shots) await component.screenshot({ path: `${shots}/chart-dark.png` })
})

for (const width of ['780px', '1240px']) {
  for (const apart of [6, 12]) {
    test(`each T0 label is nearest to its own marker and not struck through, runs ${apart} h apart at ${width}`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: 1300, height: 720 })
      const problems: string[] = []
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
        // The first frame places the labels before the Now badge is known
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
              parts: [...mark.querySelectorAll('polygon, line')].map(rect),
            }),
          )
          const lines = [
            ...svg.querySelectorAll(
              '[data-time-marker] line, [data-current-time-line]',
            ),
          ].map(rect)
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
              const struck = lines.some(
                (line) =>
                  line.x > box.left &&
                  line.x < box.right &&
                  line.top < box.bottom &&
                  line.bottom > box.top,
              )
              return [
                ...(nearest.id === id ? [] : [`${id} nearer to ${nearest.id}`]),
                ...(struck ? [`${id} struck through`] : []),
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
