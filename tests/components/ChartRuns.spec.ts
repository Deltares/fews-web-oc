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
  await expect(getTexts(component, /^\[\d\]$/)).toHaveText(['[2]', '[1]'])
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
  await expect(component.getByTestId('run-mark')).toHaveCount(0)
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
