import { test, expect, type Locator } from '@playwright/test'

const story = 'charts/v5/ChartRuns/Runs'

const getPlot = (component: Locator) =>
  component.locator('.chart-container > svg')
const getTexts = (component: Locator, text: RegExp) =>
  getPlot(component).locator('text').filter({ hasText: text })

/** The labels in the plot that lie over each other */
const getOverlaps = (component: Locator) =>
  getPlot(component).evaluate((svg) => {
    const boxes = [...svg.querySelectorAll('text')]
      .filter((text) => /^(T0 .*|\[\d\]|Now)$/.test(text.textContent ?? ''))
      .map((text) => ({
        text: text.textContent,
        box: text.getBoundingClientRect(),
      }))
    return boxes.flatMap((a, index) =>
      boxes
        .slice(index + 1)
        .filter(
          (b) =>
            a.box.left < b.box.right - 1 &&
            b.box.left < a.box.right - 1 &&
            a.box.top < b.box.bottom - 2 &&
            b.box.top < a.box.bottom - 2,
        )
        .map((b) => `${a.text} over ${b.text}`),
    )
  })

test('each run has its T0 in the legend, a number at its line and a pattern', async ({
  mount,
}) => {
  const component = await mount(story, { runs: 2 })
  await expect(component.locator('[data-legend-entry]')).toHaveText([
    /\[1\] Hindcast.*28 Dec, 12:00/,
    /\[1\] Forecast.*28 Dec, 12:00/,
    /\[2\] Hindcast.*28 Dec, 00:00/,
    /\[2\] Forecast.*28 Dec, 00:00/,
  ])
  await expect(getTexts(component, /^\[\d\]$/)).toHaveText(['[1]', '[2]'])
  await expect(component.locator('[stroke-dasharray="9 4"]')).not.toHaveCount(0)
  // The same number and pattern as in the side panel and on the map
  await expect(component.getByTestId('run-mark')).toHaveText(['[1]', '[2]'])
  await expect(
    component.getByTestId('run-mark').nth(1).locator('line'),
  ).toHaveAttribute('stroke-dasharray', '9 4')
})

test('nothing changes with one run', async ({ mount }) => {
  const component = await mount(story, { runs: 1 })
  await expect(component.locator('[data-legend-entry]')).toHaveText([
    '[1] Hindcast',
    '[1] Forecast',
  ])
  await expect(getTexts(component, /^T0/)).toHaveText(['T0'])
  await expect(getTexts(component, /^\[\d\]$/)).toHaveCount(0)
  await expect(component.getByTestId('run-mark')).toHaveText([''])
})

test('a what-if run is one in words', async ({ mount }) => {
  const component = await mount(story, { runs: 2, whatIf: true })
  await expect(component.locator('[data-legend-entry]').last()).toHaveText(
    /\[2\] Forecast.*What-if 28 Dec, 12:00/,
  )
})

for (const width of ['374px', '620px', '900px']) {
  for (const [runs, apart] of [
    [2, 1],
    [3, 12],
    [6, 1],
    [6, 12],
  ]) {
    test(`${runs} runs of ${apart} h apart all have a label at T0 at ${width}`, async ({
      mount,
    }) => {
      const component = await mount(story, { runs, apart, width })
      const numbers = Array.from({ length: runs }, (_, index) => index + 1)
      const getNamed = async () => {
        const texts = await getTexts(component, /^T0/).allTextContents()
        return texts
          .flatMap((text) => {
            const found = [...text.matchAll(/\[(\d)\]/g)].map(([, n]) =>
              Number(n),
            )
            if (!text.includes('–')) return found
            const [most, least] = found
            return numbers.filter((n) => n >= least && n <= most)
          })
          .toSorted((a, b) => a - b)
      }
      await expect.poll(getNamed).toEqual(numbers)
      await expect.poll(() => getOverlaps(component)).toEqual([])
    })
  }
}

test('the number of a line keeps off the button for a zoom', async ({
  mount,
}) => {
  const component = await mount(story, { runs: 3, zoom: [-30, 40] })
  const button = component.getByRole('button', { name: /reset zoom/i })
  await expect(button).toBeVisible()
  await expect(getTexts(component, /^\[\d\]$/)).toHaveCount(3)
  const getTop = async () => {
    const boxes = await Promise.all(
      (await getTexts(component, /^\[\d\]$/).all()).map((text) =>
        text.boundingBox(),
      ),
    )
    const { y, height } = (await button.boundingBox())!
    return Math.min(...boxes.map((box) => box!.y)) - (y + height)
  }
  await expect.poll(getTop).toBeGreaterThanOrEqual(-2)
})

/** The numbers in the plot that lie on a line that is not of a run */
const getOnLines = (component: Locator) =>
  getPlot(component).evaluate((svg) => {
    const numbers = [...svg.querySelectorAll('text')].filter((text) =>
      /^\[\d\]$/.test(text.textContent ?? ''),
    )
    const lines = [
      ...svg.querySelectorAll<SVGGeometryElement>(
        '[data-mark="rule"], path[stroke="#546e7a"]',
      ),
    ]
    const points = lines.flatMap((line) => {
      const matrix = line.getScreenCTM()!
      const length = line.getTotalLength()
      return Array.from({ length: Math.ceil(length) }, (_, at) =>
        line.getPointAtLength(at).matrixTransform(matrix),
      )
    })
    if (lines.length < 2) return ['no lines']
    return numbers
      .filter((number) => {
        const { left, right, top, bottom } = number.getBoundingClientRect()
        return points.some(
          ({ x, y }) => x > left && x < right && y > top + 3 && y < bottom - 3,
        )
      })
      .map(({ textContent }) => textContent)
  })

test('a number is not on the line of measurements or a level', async ({
  mount,
}) => {
  // At the end of the first run, and where those of the others are
  for (const level of [1.1, 1.4]) {
    const component = await mount(story, { runs: 3, measured: true, level })
    await expect(getTexts(component, /^\[1\]$/)).toHaveCount(1)
    await expect.poll(() => getOnLines(component)).toEqual([])
    await component.unmount()
  }
})

test('a number stays at its place in a zoom', async ({ mount, page }) => {
  const component = await mount(story, { runs: 3 })
  const numbers = getTexts(component, /^\[\d\]$/)
  await expect(numbers).toHaveCount(3)
  const plot = component.locator('.chart-container > svg > rect').first()
  const box = (await plot.boundingBox())!
  const getPlaces = async () =>
    Promise.all((await numbers.all()).map((number) => number.boundingBox()))
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2)
  await page.keyboard.down('Shift')
  const isInPlot = (place: Awaited<ReturnType<typeof getPlaces>>[number]) =>
    place!.x > box.x && place!.x + place!.width < box.x + box.width
  let kept = 0
  for (let step = 0; step < 6; step++) {
    await page.mouse.wheel(0, -120)
    await page.waitForTimeout(30)
    const before = await getPlaces()
    // A new place would come after a pause in the gesture
    await page.waitForTimeout(200)
    const after = await getPlaces()
    expect(after).toHaveLength(before.length)
    for (const [index, place] of before.entries()) {
      if (!isInPlot(place)) continue
      kept++
      expect(Math.abs(after[index]!.x - place!.x)).toBeLessThan(5)
      expect(Math.abs(after[index]!.y - place!.y)).toBeLessThan(5)
    }
  }
  expect(kept).toBeGreaterThan(5)
})

/** The colors of the lines of the series, each once */
const getColors = (component: Locator) =>
  getPlot(component).evaluate((svg) => {
    const colors = ['#1565c0', '#8e24aa', '#e65100', '#2e7d32']
    return colors.filter((color) =>
      svg.querySelector(`path[stroke="${color}"]`),
    )
  })

test('each run has its own color while the series load one by one', async ({
  mount,
}) => {
  const [first, second, third] = ['#1565c0', '#e65100', '#2e7d32']
  const loaded = ['f1-0']
  const component = await mount(story, { runs: 3, loaded })
  await expect.poll(() => getColors(component)).toEqual([second])
  for (const [id, colors] of [
    ['h0-0', [first, second]],
    ['f2-0', [first, second, third]],
    ['h1-0', [first, second, third]],
    ['f0-0', [first, second, third]],
    ['h2-0', [first, second, third]],
  ] as const) {
    loaded.push(id)
    await component.update({ runs: 3, loaded })
    await expect(component.locator('[data-legend-entry]')).toHaveCount(
      loaded.length,
    )
    await expect.poll(() => getColors(component)).toEqual(colors)
  }
  await expect(getTexts(component, /^\[\d\]$/)).toHaveCount(3)
})

test('runs of several lines get the colors of the series once that is known', async ({
  mount,
}) => {
  const props = { runs: 2, lines: 2 }
  const component = await mount(story, { ...props, loaded: ['f1-0'] })
  await expect.poll(() => getColors(component)).toEqual(['#e65100'])
  const series = ['#1565c0', '#8e24aa']
  await component.update({ ...props, loaded: ['f1-0', 'f1-1'] })
  await expect.poll(() => getColors(component)).toEqual(series)
  // Also when the values that say so are gone
  await component.update({ ...props, loaded: ['f1-1', 'h0-0'] })
  await expect.poll(() => getColors(component)).toEqual(series)
})

/** The colors of the lines with the pattern of a run */
const getColorsOfRun = (component: Locator, dash: string) =>
  getPlot(component).evaluate(
    (svg, dash) => [
      ...new Set(
        [...svg.querySelectorAll(`path[stroke-dasharray="${dash}"]`)].map(
          (path) => path.getAttribute('stroke'),
        ),
      ),
    ],
    dash,
  )
const [SECOND, THIRD] = ['9 4', '4 3']

test('a forecast with the history of its hindcast has the color of its run', async ({
  mount,
}) => {
  const props = { runs: 3, history: true, fewsColors: true }
  const loaded = ['f0-0', 'f1-0', 'f2-0']
  const component = await mount(story, { ...props, loaded })
  for (const id of ['h0-0', 'h1-0', 'h2-0']) {
    loaded.push(id)
    await component.update({ ...props, loaded })
    await expect(component.locator('[data-legend-entry]')).toHaveCount(
      loaded.length,
    )
    await expect
      .poll(() => getColorsOfRun(component, SECOND))
      .toEqual(['#e65100'])
    await expect
      .poll(() => getColorsOfRun(component, THIRD))
      .toEqual(['#2e7d32'])
  }
  await expect(getTexts(component, /^\[\d\]$/)).toHaveCount(3)

  // Without one of the two the other is still there
  const lines = getPlot(component).locator(
    `path[stroke-dasharray="${SECOND}"]:visible`,
  )
  await expect(lines).toHaveCount(2)
  for (const name of [/\[2\] Forecast/, /\[2\] Hindcast/]) {
    const entry = component
      .locator('[data-legend-entry]')
      .filter({ hasText: name })
    await entry.click()
    await expect(lines).toHaveCount(1)
    await entry.click()
    await expect(lines).toHaveCount(2)
  }
})

test('a color is of the same series in each run when a run has several lines', async ({
  mount,
}) => {
  const component = await mount(story, {
    runs: 3,
    history: true,
    fewsColors: true,
    // The hindcast has other values than the forecast
    hindcastPart: 0.8,
  })
  await expect(component.locator('[data-legend-entry]')).toHaveCount(6)
  for (const dash of [SECOND, THIRD])
    await expect
      .poll(async () => (await getColorsOfRun(component, dash)).toSorted())
      .toEqual(['#00838f', '#1e88e5'])
  // The legend says the same
  const symbols = component.locator(
    '[data-legend-entry]:has-text("Hindcast") svg [stroke="#00838f"]',
  )
  await expect(symbols).toHaveCount(3)
})
