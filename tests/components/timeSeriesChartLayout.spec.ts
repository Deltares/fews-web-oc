import { expect, test, type Page } from '@playwright/test'

type Engine = 'v4' | 'v5'

const chartEngines: Record<
  Engine,
  {
    chart: string
    canvas: string
    brushSelection: string
    /** Height of each chart's SVG when the container shows `count` charts */
    svgHeight: (count: number) => number
  }
> = {
  v4: {
    chart: '.chart-with-chips',
    canvas: '.chart-container svg .canvas > rect',
    brushSelection: '.brush .selection',
    svgHeight: (count) => (count <= 2 ? 358 : 216),
  },
  v5: {
    chart: '.chart-v5',
    canvas: '.chart-container > svg > rect:not([data-layer])',
    brushSelection: '[data-layer="brush"] [data-brush-selection]',
    // Beyond three charts the v5 plots shrink to their 160px minimum height
    svgHeight: (count) => (count <= 2 ? 358 : count === 3 ? 216 : 160),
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
        .toBe(count > 3)
    })
  }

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
      await expect(fixture.locator('.chart-controls-container')).toHaveCount(4)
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
