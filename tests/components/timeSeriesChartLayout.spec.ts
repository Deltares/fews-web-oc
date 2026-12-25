import { expect, test, type Page } from '@playwright/test'

type Engine = 'v4' | 'v5'

const chartEngines: Record<
  Engine,
  {
    chart: string
    canvas: string
    brushSelection: string
    legend: string
    /** Height of each chart's SVG when the container shows `count` charts */
    svgHeight: (count: number) => number
  }
> = {
  v4: {
    chart: '.chart-with-chips',
    canvas: '.chart-container svg .canvas > rect',
    brushSelection: '.brush .selection',
    legend: '.chart-controls-container',
    // One chart fills the container, which is wider than high
    svgHeight: (count) => (count === 1 ? 784 : count === 2 ? 358 : 216),
  },
  v5: {
    chart: '.chart-v5',
    canvas: '.chart-container > svg > rect:not([data-layer])',
    brushSelection: '[data-layer="brush"] [data-brush-selection]',
    legend: '.chart-legend',
    // The legend is one row. Five charts shrink to their minimum height
    svgHeight: (count) => [824, 398, 256, 185, 160][count - 1],
  },
}

async function mountChartStory(page: Page, story: string, engine: Engine) {
  await page.setViewportSize({ width: 1280, height: 1080 })
  await page.goto('/playwright/gallery/index.html')
  await page.waitForFunction(
    () =>
      typeof (window as typeof window & { mount?: unknown }).mount ===
      'function',
  )
  await page.evaluate(
    async ({ story, engine }) => {
      const gallery = window as typeof window & {
        mount: (params: {
          story: string
          props: Record<string, unknown>
        }) => Promise<void>
      }
      await gallery.mount({
        story: `components/charts/TimeSeriesChart/${story}`,
        props: { engine },
      })
    },
    { story, engine },
  )
  return page.getByTestId('chart-container')
}

/**
 * The height rule before one chart could fill its container. The v4 chart was
 * never lower than 400px, the v5 chart never higher than its container.
 */
function previousHeight(engine: Engine, height: number) {
  const limit = Math.max(height / 2, 400)
  return engine === 'v4' ? limit : Math.min(height, limit)
}

const panels = [
  { name: 'a wide maximized panel', width: 1170, height: 700 },
  { name: 'a narrow and tall panel', width: 502, height: 620 },
  { name: 'a low dashboard panel', width: 600, height: 280 },
  { name: 'a tall panel', width: 900, height: 1200 },
  { name: 'a very narrow panel', width: 360, height: 1000 },
]

for (const engine of ['v4', 'v5'] as const) {
  const selectors = chartEngines[engine]
  for (const { count, story } of [
    { count: 1, story: 'OneChart' },
    { count: 2, story: 'TwoCharts' },
    { count: 3, story: 'ThreeCharts' },
    { count: 4, story: 'FourCharts' },
    { count: 5, story: 'FiveCharts' },
  ]) {
    test(`renders ${count} mock ${engine} charts in an 852px container`, async ({
      page,
    }) => {
      const fixture = await mountChartStory(page, story, engine)
      await expect(fixture.locator(selectors.chart)).toHaveCount(count)
      const svgs = fixture.locator('.chart-container svg')
      await expect(svgs).toHaveCount(count)
      expect(
        await fixture.evaluate(
          (element) => element.getBoundingClientRect().height,
        ),
      ).toBe(852)
      const expectedSvgHeight = selectors.svgHeight(count)
      await expect
        .poll(() =>
          svgs.evaluateAll((elements) =>
            elements.map((element) =>
              Math.round(element.getBoundingClientRect().height),
            ),
          ),
        )
        .toEqual(Array(count).fill(expectedSvgHeight))
      await expect
        .poll(() =>
          fixture.evaluate(
            (element) => element.scrollHeight > element.clientHeight,
          ),
        )
        // The lower legends of v5 leave room for four charts
        .toBe(count > (engine === 'v5' ? 4 : 3))
    })
  }

  for (const { name, width, height } of panels) {
    test(`one ${engine} chart fills ${name}, not higher than wide`, async ({
      mount,
      page,
    }) => {
      const component = await mount(
        'components/charts/TimeSeriesChart/OneChart',
        { engine, width, height },
      )
      const chart = component.locator(selectors.chart)
      const chartHeight = () =>
        chart.evaluate((element) =>
          Math.round(element.getBoundingClientRect().height),
        )
      const expected = Math.max(
        previousHeight(engine, height),
        Math.min(height, width),
      )

      await expect.poll(chartHeight).toBe(expected)
      // It stays there: no resize loop
      const heights = await chart.evaluate(async (element) => {
        const seen = new Set<number>()
        for (let frame = 0; frame < 30; frame++) {
          await new Promise(requestAnimationFrame)
          seen.add(Math.round(element.getBoundingClientRect().height))
        }
        return [...seen]
      })
      expect(heights).toEqual([expected])
      await expect(
        page.getByRole('button', { name: 'Show only this chart' }),
      ).toHaveCount(0)
    })
  }

  test(`one ${engine} chart follows the size of its panel`, async ({
    mount,
  }) => {
    const story = 'components/charts/TimeSeriesChart/OneChart'
    const component = await mount(story, { engine, width: 1170, height: 700 })
    const chartHeight = () =>
      component
        .locator(selectors.chart)
        .evaluate((element) =>
          Math.round(element.getBoundingClientRect().height),
        )
    await expect.poll(chartHeight).toBe(700)
    await component.update({ engine, width: 450, height: 700 })
    await expect.poll(chartHeight).toBe(450)
  })

  test(`two ${engine} charts stay equal in a tall panel`, async ({ mount }) => {
    const component = await mount(
      'components/charts/TimeSeriesChart/TwoCharts',
      { engine, width: 1170, height: 1000 },
    )
    await expect
      .poll(() =>
        component
          .locator(selectors.chart)
          .evaluateAll((elements) =>
            elements.map((element) =>
              Math.round(element.getBoundingClientRect().height),
            ),
          ),
      )
      .toEqual([500, 500])
  })

  test(`one weighted ${engine} chart fills its panel`, async ({ mount }) => {
    const component = await mount(
      'components/charts/TimeSeriesChart/OneWeightedChart',
      { engine, width: 900, height: 700 },
    )
    await expect
      .poll(() =>
        component
          .locator(selectors.chart)
          .evaluate((element) =>
            Math.round(element.getBoundingClientRect().height),
          ),
      )
      .toBe(700)
  })

  for (const withBrush of [false, true]) {
    test(`${engine} canvas heights follow plot weights 1, 2, 2, 1 in an 861px container${withBrush ? ' with brushes' : ''}`, async ({
      page,
    }) => {
      // The v5 minimum chart height (axes, brush and an 80px plot) does not
      // fit four charts with brushes in 861px, so they overflow and lose
      // their weights. Remove this once it is fixed:
      // https://github.com/Deltares/fews-web-oc/issues/2541
      test.fail(
        engine === 'v5' && withBrush,
        'v5 charts with brushes overflow the container (#2541)',
      )
      const fixture = await mountChartStory(
        page,
        withBrush ? 'FourWeightedChartsWithBrush' : 'FourWeightedCharts',
        engine,
      )
      const brushes = fixture.locator('.brush-container svg')
      await expect(brushes).toHaveCount(withBrush ? 4 : 0)
      if (withBrush) {
        await expect
          .poll(() =>
            brushes.evaluateAll((elements) =>
              elements.map((element) => element.getBoundingClientRect().height),
            ),
          )
          .toEqual([60, 60, 60, 60])
        await expect(fixture.locator(selectors.brushSelection)).toHaveCount(4)
      }
      const canvases = fixture.locator(selectors.canvas)
      await expect(canvases).toHaveCount(4)
      await expect(fixture.locator(selectors.legend)).toHaveCount(4)
      expect(
        await fixture.evaluate(
          (element) => element.getBoundingClientRect().height,
        ),
      ).toBe(861)
      await expect
        .poll(async () => {
          const heights = await canvases.evaluateAll((elements) =>
            elements.map((element) => Number(element.getAttribute('height'))),
          )
          const weights = [1, 2, 2, 1]
          if (withBrush) return heights.every((height) => height >= 80)
          return (
            heights[0] > 0 &&
            heights.every(
              (height, index) =>
                Math.abs(height - heights[0] * weights[index]) <= 2,
            )
          )
        })
        .toBe(true)
      await expect
        .poll(() =>
          fixture.evaluate(
            (element) => element.scrollHeight > element.clientHeight,
          ),
        )
        .toBe(false)
    })
  }

  test(`keeps a usable canvas for weighted ${engine} charts in a compact container`, async ({
    page,
  }) => {
    // In v5 only the first compact weighted chart gets its axis margins; the
    // others keep a 0px plot. Remove this once it is fixed:
    // https://github.com/Deltares/fews-web-oc/issues/2541
    test.fail(
      engine === 'v5',
      'v5 compact weighted charts keep an empty plot (#2541)',
    )
    const fixture = await mountChartStory(
      page,
      'ThreeCompactWeightedCharts',
      engine,
    )
    const svgs = fixture.locator('.chart-container svg')
    const canvases = fixture.locator(selectors.canvas)
    await expect(svgs).toHaveCount(3)
    await expect(canvases).toHaveCount(3)
    await expect
      .poll(() =>
        svgs.evaluateAll((elements) =>
          elements.map((element) =>
            Math.round(element.getBoundingClientRect().height),
          ),
        ),
      )
      .toEqual([145, 145, 145])
    await expect
      .poll(() =>
        canvases.evaluateAll((elements) =>
          elements.map((element) => Number(element.getAttribute('height'))),
        ),
      )
      .toEqual([80, 80, 80])
    await expect
      .poll(() =>
        fixture.evaluate(
          (element) => element.scrollHeight > element.clientHeight,
        ),
      )
      .toBe(true)
  })
}
