import { expect, test, type Locator } from '@playwright/test'

const story = 'charts/v5/TimeSeriesChartV5/ChartStates'

const plotSvg = (chart: Locator) => chart.locator('svg.fews-chart')

const heights = (charts: Locator) =>
  charts.evaluateAll((elements) =>
    elements.map((element) =>
      Math.round(element.getBoundingClientRect().height),
    ),
  )

test('a chart without values says so, without numbers on the value axis', async ({
  mount,
}) => {
  const component = await mount(story, { kind: 'noValues' })
  const charts = component.locator('.chart-v5')
  const empty = charts.first()

  await expect(
    empty.getByText('No values from 3 to 22 May 2026.'),
  ).toBeVisible()
  await expect(empty.getByText('Level at a station')).toBeVisible()
  await expect(empty.getByText('Level first')).toBeVisible()
  // The dates stay, the value axis has no numbers
  await expect(plotSvg(empty)).toContainText('May')
  await expect(plotSvg(empty)).not.toContainText('1.0')
  await expect(plotSvg(charts.nth(1))).toContainText('Water level')

  // The other chart gets the room
  await expect.poll(async () => (await heights(charts))[0]).toBeLessThan(250)
  await expect.poll(async () => (await heights(charts))[1]).toBeGreaterThan(400)
})

test('a chart that could not be loaded can be tried again', async ({
  mount,
}) => {
  const component = await mount(story, { kind: 'failed' })
  const chart = component.locator('.chart-v5').first()

  await expect(chart.getByText('The values could not be loaded.')).toBeVisible()
  await expect(chart.locator('.chart-container')).toBeHidden()
  await chart.getByRole('button', { name: 'Try again' }).click()
  await expect(component.getByTestId('action')).toHaveText('retry first')
})

test('a failed request next to loaded values keeps the plot', async ({
  mount,
}) => {
  const component = await mount(story, { kind: 'partly' })
  const chart = component.locator('.chart-v5').first()

  await expect(
    chart.getByText('Some values could not be loaded.'),
  ).toBeVisible()
  await expect(chart.locator('.chart-container > svg')).toBeVisible()
  await chart.getByRole('button', { name: 'Try again' }).click()
  await expect(component.getByTestId('action')).toHaveText('retry other')
})

test('a chart of words says why and offers the table', async ({ mount }) => {
  const component = await mount(story, { kind: 'words' })
  const chart = component.locator('.chart-v5').first()

  await expect(chart).toContainText('values that are words, not numbers')
  await chart.getByRole('button', { name: 'Show as table' }).click()
  await expect(component.getByTestId('action')).toHaveText('table')
})

test('says nothing while the first load runs and keeps the height', async ({
  mount,
}) => {
  const component = await mount(story, { kind: 'loading' })
  const charts = component.locator('.chart-v5')

  await expect(charts.first().locator('.chart-container > svg')).toBeVisible()
  await expect(component.locator('.chart-state-message')).toHaveCount(0)
  await expect
    .poll(async () => {
      const [first, second] = await heights(charts)
      return first === second
    })
    .toBe(true)
})

test('a zoomed chart shows the period and resets the zoom', async ({
  mount,
  page,
}) => {
  const component = await mount(story, { kind: 'loading' })
  const chart = component.locator('.chart-v5').nth(1)
  const plot = chart.locator('.chart-container > svg > rect:not([data-layer])')
  const reset = chart.getByRole('button', { name: /^Reset zoom, showing/ })
  await expect(plot).toBeVisible()
  await expect(reset).toHaveCount(0)

  const box = (await plot.boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width * 0.25, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, y, { steps: 5 })
  await page.mouse.up()

  await expect(reset).toBeVisible()
  await expect(reset).toContainText(/May.*–.*May/)
  // Inside the plot, so below the labels above it
  const button = (await reset.boundingBox())!
  const zoomedPlot = (await plot.boundingBox())!
  expect(button.y).toBeGreaterThanOrEqual(zoomedPlot.y)
  expect(button.x + button.width).toBeLessThanOrEqual(
    zoomedPlot.x + zoomedPlot.width,
  )
  await reset.press('Enter')
  await expect(reset).toHaveCount(0)
  await expect(chart).toBeFocused()
})

test('uses German texts', async ({ mount }) => {
  const component = await mount(story, { kind: 'noValues', locale: 'de' })
  await expect(
    component.getByText('Keine Werte vom 3. Mai bis 22. Mai 2026.'),
  ).toBeVisible()
})

test('a chart of values against values has no times or internal names', async ({
  mount,
}) => {
  const component = await mount('charts/v5/TimeSeriesChartV5/ValueAxis')
  const svg = component.locator('svg.fews-chart')

  await expect(svg).toContainText('Level upstream')
  await expect(component).not.toContainText('1970')
  await expect(component).not.toContainText('.001')
  await expect(component).not.toContainText('points')
  await expect(svg).toContainText('2.5')
})

for (const kind of ['noValues', 'unreliable', 'failed', 'words']) {
  test(`a single chart keeps its height when it is ${kind}`, async ({
    mount,
  }) => {
    const component = await mount(story, { kind, single: true })
    const chart = component.locator('.chart-v5')
    const message = chart.locator('.chart-state-message')

    await expect(message).toBeVisible()
    // As high as with a plot in a panel of 700px
    await expect.poll(async () => (await heights(chart))[0]).toBe(700)
    const box = (await message.boundingBox())!
    const chartBox = (await chart.boundingBox())!
    const middle = box.y + box.height / 2 - chartBox.y
    expect(middle).toBeGreaterThan(250)
    expect(middle).toBeLessThan(450)
  })
}

test('a chart with only unreliable values offers the table', async ({
  mount,
}) => {
  const component = await mount(story, { kind: 'unreliable' })
  const chart = component.locator('.chart-v5').first()

  await expect(
    chart.getByText('Only unreliable values from 3 to 22 May 2026.'),
  ).toBeVisible()
  await expect(plotSvg(chart)).not.toContainText('1.0')
  await chart.getByRole('button', { name: 'Show as table' }).click()
  await expect(component.getByTestId('action')).toHaveText('table')
})

for (const placement of [
  'upper left',
  'upper right',
  'lower left',
  'lower right',
]) {
  for (const width of [900, 502]) {
    test(`reset zoom is free of a legend ${placement} at ${width}px`, async ({
      mount,
      page,
    }) => {
      const component = await mount(story, {
        kind: 'loading',
        placement,
        width,
      })
      const chart = component.locator('.chart-v5').nth(1)
      const plot = chart.locator(
        '.chart-container > svg > rect:not([data-layer])',
      )
      await expect(plot).toBeVisible()
      const box = (await plot.boundingBox())!
      const y = box.y + box.height / 2
      await page.mouse.move(box.x + box.width * 0.35, y)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width * 0.65, y, { steps: 5 })
      await page.mouse.up()

      const reset = chart.getByRole('button', { name: /^Reset zoom/ })
      await expect(reset).toBeVisible()
      const button = (await reset.boundingBox())!
      const legend = (await chart.locator('.chart-controls').boundingBox())!
      const overlaps =
        button.x < legend.x + legend.width &&
        legend.x < button.x + button.width &&
        button.y < legend.y + legend.height &&
        legend.y < button.y + button.height
      expect(overlaps).toBe(false)
    })
  }
}

const overlap = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) =>
  a.x < b.x + b.width - 0.5 &&
  b.x < a.x + a.width - 0.5 &&
  a.y < b.y + b.height - 0.5 &&
  b.y < a.y + a.height - 0.5

for (const kind of ['noValues', 'unreliable']) {
  for (const locale of ['en-GB', 'de']) {
    for (const placement of ['above chart', 'upper left', 'lower right']) {
      for (const width of [320, 420, 502, 640, 900]) {
        test(`nothing overlaps: ${kind}, ${locale}, legend ${placement}, ${width}px`, async ({
          mount,
        }) => {
          const component = await mount(story, {
            kind,
            locale,
            placement,
            width,
            zoomed: true,
          })
          const chart = component.locator('.chart-v5').first()
          const message = chart.locator('.chart-state-message')
          const reset = chart.getByRole('button', {
            name: /^(Reset zoom|Zoom zurücksetzen)/,
          })
          const parts = [
            message.locator('span').first(),
            reset,
            chart.getByRole('button', { name: /^Level first/ }),
          ]
          if (kind === 'unreliable') {
            parts.push(
              message.getByRole('button', {
                name: /^(Show as table|Als Tabelle anzeigen)$/,
              }),
            )
          }
          await expect(chart.locator('.chart-container > svg')).toBeVisible()
          await expect(reset).toBeVisible()

          // Polled, as the plot follows the height of the message
          await expect(async () => {
            const chartBox = (await chart.boundingBox())!
            const boxes = []
            for (const part of parts) boxes.push((await part.boundingBox())!)
            for (const [index, box] of boxes.entries()) {
              for (const other of boxes.slice(index + 1)) {
                expect(overlap(box, other)).toBe(false)
              }
              expect(box.y).toBeGreaterThanOrEqual(chartBox.y)
              expect(box.y + box.height).toBeLessThanOrEqual(
                chartBox.y + chartBox.height,
              )
              expect(box.x + box.width).toBeLessThanOrEqual(
                chartBox.x + chartBox.width,
              )
            }
          }).toPass()
          // Nothing lies over the buttons
          for (const button of await message.getByRole('button').all()) {
            await button.click({ trial: true })
          }
          await reset.click({ trial: true })
        })
      }
    }
  }
}

test('reset zoom is shortened to its icon when the row has no room', async ({
  mount,
}) => {
  const component = await mount(story, {
    kind: 'unreliable',
    width: 420,
    zoomed: true,
  })
  const chart = component.locator('.chart-v5').first()
  const reset = chart.getByRole('button', { name: /^Reset zoom, showing/ })

  // The text is hidden, so 1px wide
  await expect
    .poll(
      async () => (await reset.locator('[data-fitted]').boundingBox())!.width,
    )
    .toBeLessThanOrEqual(1)
  await expect(reset).toHaveAttribute('title', /^Reset zoom, showing/)
  // The message stays whole
  await expect(
    chart.getByText('Only unreliable values from 3 to 22 May 2026.'),
  ).toBeVisible()
  await reset.click()
  await expect(reset).toHaveCount(0)
})

test('reset zoom keeps its period when the row has room', async ({ mount }) => {
  const component = await mount(story, {
    kind: 'noValues',
    width: 900,
    zoomed: true,
  })
  const chart = component.locator('.chart-v5').first()

  await expect(
    chart.getByRole('button', { name: /^Reset zoom, showing/ }),
  ).toContainText(/May.*–.*May/)
})

for (const zoomed of [false, true]) {
  for (const single of [false, true]) {
    test(`a chart of words has one message, zoomed ${zoomed}, single ${single}`, async ({
      mount,
    }) => {
      const component = await mount(story, { kind: 'words', zoomed, single })
      const chart = component.locator('.chart-v5').first()

      await expect(chart).toContainText('values that are words, not numbers')
      await expect(chart.locator('.chart-state-message')).toHaveCount(1)
      await expect(chart).not.toContainText('No values')
      await expect(
        chart.getByRole('button', { name: /^Reset zoom/ }),
      ).toHaveCount(zoomed ? 1 : 0)
    })
  }
}

/** A low zoomed chart with a message, of which the width can be changed */
async function mountResizable(
  mount: (id: string, props: object) => Promise<Locator>,
  width: number,
) {
  const component = await mount(story, {
    kind: 'unreliable',
    width,
    zoomed: true,
  })
  const chart = component.locator('.chart-v5').first()
  const reset = chart.getByRole('button', { name: /^Reset zoom, showing/ })
  const setWidth = (value: number) =>
    component
      .locator('.chart-v5')
      .first()
      .evaluate((element, px) => {
        element.parentElement!.style.width = `${px}px`
      }, value)
  // With the period it is over 200px wide
  const isShortened = async () =>
    ((await reset.boundingBox())?.width ?? Number.POSITIVE_INFINITY) < 100
  return { component, chart, reset, setWidth, isShortened }
}

for (const [name, from, to, before, after] of [
  ['full to icon', 900, 420, false, true],
  ['icon to icon', 420, 419, true, true],
  ['icon to full', 420, 900, true, false],
] as const) {
  test(`reset zoom keeps the focus from ${name}`, async ({ mount }) => {
    const { reset, setWidth, isShortened } = await mountResizable(mount, from)
    await expect.poll(isShortened).toBe(before)
    await reset.focus()
    const element = await reset.elementHandle()

    await setWidth(to)

    await expect.poll(isShortened).toBe(after)
    await expect(reset).toBeFocused()
    expect(await element!.evaluate((node) => node.isConnected)).toBe(true)
  })
}

test('reset zoom keeps the focus when the zoom changes under it', async ({
  mount,
}) => {
  const { component, reset, isShortened } = await mountResizable(mount, 420)
  await expect.poll(isShortened).toBe(true)
  await reset.focus()

  // A click from script, which leaves the focus where it is
  await component
    .getByRole('button', { name: 'Zoom further' })
    .evaluate((button: HTMLElement) => button.click())

  await expect(reset).toHaveAccessibleName(/5 May.*6 May/)
  await expect(reset).toBeFocused()
})

test('widening and narrowing past the switch gives no ResizeObserver error', async ({
  mount,
  page,
}) => {
  const { setWidth, isShortened } = await mountResizable(mount, 420)
  await expect.poll(isShortened).toBe(true)
  await page.evaluate(() => {
    const errors: string[] = []
    Object.assign(window, { errors })
    window.addEventListener('error', (event) => errors.push(event.message))
  })

  for (const [width, shortened] of [
    [900, false],
    [420, true],
    [900, false],
    [320, true],
    [900, false],
    [420, true],
  ] as const) {
    await setWidth(width)
    await expect.poll(isShortened).toBe(shortened)
    // Errors of this layout are reported before the next frame
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(resolve)),
    )
  }

  expect(
    await page.evaluate(
      () => (window as unknown as { errors: string[] }).errors,
    ),
  ).toEqual([])
})
