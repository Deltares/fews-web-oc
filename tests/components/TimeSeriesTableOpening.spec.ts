import { test, expect, type Locator } from '@playwright/test'
import { expectNoViolations } from './axe'

// Where the time series table opens, the lines of T0 and Now between its
// rows, and the buttons of the status line that go to them

const story = 'table/TimeSeriesTableReading/Forecast'
const t0 = '2025-03-04T13:00:00.000Z'
/** The first row after Now, which is 18 minutes past the hour */
const rowAfterNow = '2025-03-05T13:20:00.000Z'
const rowBeforeNow = '2025-03-05T13:10:00.000Z'
/** The forecast ends two days after T0 */
const lastValue = '2025-03-06T13:00:00.000Z'
const firstRow = '2025-03-01T00:00:00.000Z'
const lastRow = '2025-03-08T23:50:00.000Z'

function row(component: Locator, id: string) {
  return component.locator(`tbody tr[data-row-id="${id}"]`)
}

function line(component: Locator, id: 't0' | 'now') {
  return component.getByTestId(`table-time-line-${id}`)
}

function scrollTop(component: Locator) {
  return component
    .locator('.ui-table__viewport')
    .evaluate((element) => element.scrollTop)
}

/** Waits until the table has stopped scrolling and gives where it is */
async function settledScrollTop(component: Locator) {
  let previous = -1
  await expect
    .poll(async () => {
      const current = await scrollTop(component)
      const settled = current === previous
      previous = current
      return settled
    })
    .toBe(true)
  return previous
}

/** The distance between the line and the edge of a row, in pixels */
function distanceToRow(
  component: Locator,
  lineId: 't0' | 'now',
  rowId: string,
  edge: 'top' | 'bottom',
) {
  return component.evaluate(
    (element, [lineId, rowId, edge]) => {
      const lineBounds = element
        .querySelector(`[data-testid="table-time-line-${lineId}"]`)!
        .getBoundingClientRect()
      const rowBounds = element
        .querySelector(`tbody tr[data-row-id="${rowId}"]`)!
        .getBoundingClientRect()
      const middle = (lineBounds.top + lineBounds.bottom) / 2
      return Math.abs(middle - rowBounds[edge as 'top' | 'bottom'])
    },
    [lineId, rowId, edge],
  )
}

test.describe('where the time series table opens', () => {
  test('opens at Now without a selected time', async ({ mount }) => {
    const component = await mount(story)
    await expect(row(component, rowAfterNow)).toBeInViewport()
    await expect(row(component, rowBeforeNow)).toBeInViewport()
    await expect(line(component, 'now')).toBeInViewport()
    await expect(row(component, lastRow)).toHaveCount(0)
  })

  test('opens at the selected time', async ({ mount }) => {
    const component = await mount(story, { selected: t0 })
    await expect(row(component, t0)).toBeInViewport()
    await expect(row(component, t0)).toHaveAttribute('aria-selected', 'true')
    await expect(row(component, rowAfterNow)).toHaveCount(0)
  })

  test('opens at the nearest row for a selected time outside the rows', async ({
    mount,
  }) => {
    const component = await mount(story, {
      selected: '2025-04-01T00:00:00.000Z',
    })
    await expect(row(component, lastRow)).toBeInViewport()
    const back = component.getByTestId('return-to-selected-date')
    await expect(back).toHaveAttribute('aria-disabled', 'true')
  })

  test('opens at the last value when Now is outside the rows', async ({
    mount,
  }) => {
    const component = await mount(story, { now: 'none' })
    await expect(row(component, lastValue)).toBeInViewport()
    await expect(line(component, 'now')).toHaveCount(0)
    await expect(component.getByTestId('jump-to-now')).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  test('keeps the configured sort order', async ({ mount }) => {
    const component = await mount(story, { sort: 'ascending' })
    await expect(row(component, rowAfterNow)).toBeInViewport()
    await expect(
      component.getByRole('columnheader', { name: 'Date' }),
    ).toHaveAttribute('aria-sort', 'ascending')
    const order = await component.evaluate(
      (element, [before, after]) =>
        element
          .querySelector(`tr[data-row-id="${before}"]`)!
          .getBoundingClientRect().top <
        element
          .querySelector(`tr[data-row-id="${after}"]`)!
          .getBoundingClientRect().top,
      [rowBeforeNow, rowAfterNow],
    )
    expect(order).toBe(true)
  })

  test('does not move when the data refreshes', async ({ mount }) => {
    const component = await mount(story)
    await expect(line(component, 'now')).toBeInViewport()
    const opened = await settledScrollTop(component)

    // Before the user scrolled: the same data gives the same place
    await component.getByTestId('refresh').click()
    await expect(component.getByTestId('table-status-activity')).toBeEmpty()
    expect(await settledScrollTop(component)).toBe(opened)

    await component.locator('.ui-table__viewport').hover()
    await component.page().mouse.wheel(0, 900)
    await expect.poll(() => scrollTop(component)).toBeGreaterThan(opened + 500)
    const scrolled = await settledScrollTop(component)

    await component.getByTestId('refresh').click()
    await expect(component.getByTestId('refresh-count')).toHaveText('2')
    // The table is updated after a short wait
    await component.page().waitForTimeout(1200)
    expect(await settledScrollTop(component)).toBe(scrolled)
  })

  test('follows a newly selected time', async ({ mount }) => {
    const component = await mount(story)
    await expect(line(component, 'now')).toBeInViewport()
    await component.getByTestId('select-t0').click()
    await expect(row(component, t0)).toBeInViewport()
    await expect(row(component, t0)).toHaveAttribute('aria-selected', 'true')
  })
})

test.describe('lines of T0 and Now in the time series table', () => {
  for (const sort of ['descending', 'ascending'] as const) {
    test(`marks T0 and Now between the rows, ${sort}`, async ({ mount }) => {
      const component = await mount(story, { sort })
      // The line is on the side of the earlier rows
      const edge = sort === 'descending' ? 'bottom' : 'top'

      await expect(line(component, 'now')).toBeInViewport()
      await expect(
        component.getByTestId('table-time-line-label-now'),
      ).toHaveText(/^Now \d\d:\d\d$/)
      await expect
        .poll(() => distanceToRow(component, 'now', rowAfterNow, edge))
        .toBeLessThanOrEqual(1.5)

      await component.getByTestId('jump-to-t0').click()
      await expect(line(component, 't0')).toBeInViewport()
      await expect(
        component.getByTestId('table-time-line-label-t0'),
      ).toHaveText(/^T0 \d\d:\d\d$/)
      await expect
        .poll(() => distanceToRow(component, 't0', t0, edge))
        .toBeLessThanOrEqual(1.5)
    })
  }

  test('the labels cover no date and no value', async ({ mount }) => {
    const component = await mount(story)
    await component.getByTestId('jump-to-t0').click()
    await expect(line(component, 't0')).toBeInViewport()
    for (const scrollLeft of [0, 400]) {
      await component
        .locator('.ui-table__viewport')
        .evaluate((element, left) => (element.scrollLeft = left), scrollLeft)
      await expect
        .poll(() =>
          component.evaluate((element) => {
            const label = element
              .querySelector('[data-testid="table-time-line-label-t0"]')!
              .getBoundingClientRect()
            const viewport = element
              .querySelector('.ui-table__viewport')!
              .getBoundingClientRect()
            // The text of every cell that is drawn: dates, values and dashes
            const texts = [
              ...element.querySelectorAll('tbody .table-date-value'),
              ...element.querySelectorAll('tbody .value'),
            ]
            const covered = texts.filter((text) => {
              const bounds = text.getBoundingClientRect()
              return (
                bounds.left < label.right &&
                bounds.right > label.left &&
                bounds.top < label.bottom &&
                bounds.bottom > label.top
              )
            }).length
            return {
              covered,
              visible:
                label.left >= viewport.left && label.right <= viewport.right,
            }
          }),
        )
        .toEqual({ covered: 0, visible: true })
    }
  })

  test('says in the row where the line is, for a screen reader', async ({
    mount,
  }) => {
    const component = await mount(story)
    await expect(
      row(component, rowAfterNow).locator('td[data-column-id="date"]'),
    ).toContainText(/, from Now \d\d:\d\d$/)
    await expect(line(component, 'now')).toHaveAttribute('aria-hidden', 'true')
    await component.getByTestId('jump-to-t0').click()
    await expect(
      row(component, t0).locator('td[data-column-id="date"]'),
    ).toContainText(/, from T0 \d\d:\d\d$/)
  })

  test('has no T0 line when the runs have more than one T0', async ({
    mount,
  }) => {
    const component = await mount(story, {
      t0s: [t0, '2025-03-03T13:00:00.000Z'],
      selected: t0,
    })
    await expect(row(component, t0)).toBeInViewport()
    await expect(line(component, 't0')).toHaveCount(0)
    await expect(component.getByTestId('jump-to-t0')).toHaveCount(0)
    await expect(component.getByTestId('jump-to-now')).toBeVisible()
  })

  test('Now follows the clock', async ({ mount, page }) => {
    await page.clock.install({ time: new Date('2025-03-05T13:18:30.000Z') })
    const component = await mount(story)
    const label = component.getByTestId('table-time-line-label-now')
    await expect(label).toBeVisible()
    const before = await label.innerText()
    await page.clock.fastForward(11 * 60_000)
    await expect(label).not.toHaveText(before)
    await expect
      .poll(() =>
        distanceToRow(component, 'now', '2025-03-05T13:30:00.000Z', 'bottom'),
      )
      .toBeLessThanOrEqual(1.5)
  })
})

test.describe('status line of the time series table', () => {
  test('goes to T0, to Now and back to the selected time', async ({
    mount,
    page,
  }) => {
    const component = await mount(story, { selected: lastValue })
    await expect(row(component, lastValue)).toBeInViewport()
    // The button in the status line replaces the one that floated over the rows
    await expect(component.locator('.table-date-return')).toHaveCount(0)

    await component.getByTestId('jump-to-t0').click()
    await expect(row(component, t0)).toBeInViewport()
    await expect(row(component, lastValue)).toHaveCount(0)

    await component.getByTestId('jump-to-now').click()
    await expect(row(component, rowAfterNow)).toBeInViewport()

    const back = component.getByTestId('return-to-selected-date')
    await expect(back.locator('time')).toHaveAttribute('datetime', lastValue)
    await expect(back).toHaveText(/^\d\d:\d\d$/)
    await expect(back.locator('.mdi-arrow-up')).toHaveCount(1)
    await back.hover()
    await expect(
      page.getByRole('tooltip', { name: /^Go to: selected time, .*2025/ }),
    ).toBeVisible()
    await back.click()
    await expect(row(component, lastValue)).toBeInViewport()
    await expect(back.locator('.mdi-arrow-up')).toHaveCount(0)
  })

  test('the buttons work with the keyboard and say where they go', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    const toT0 = component.getByTestId('jump-to-t0')
    await toT0.focus()
    await expect(toT0).toHaveAccessibleName('T0')
    await expect(toT0).toHaveAccessibleDescription(/^Go to: T0, .*2025/)
    await page.keyboard.press('Enter')
    await expect(row(component, t0)).toBeInViewport()
  })

  test('a button without a time is hidden', async ({ mount }) => {
    const component = await mount(story, { t0s: [] })
    await expect(component.getByTestId('jump-to-now')).toBeVisible()
    await expect(component.getByTestId('jump-to-t0')).toHaveCount(0)
    await expect(component.getByTestId('return-to-selected-date')).toHaveCount(
      0,
    )
  })

  test('a button whose time is outside the rows does nothing and says why', async ({
    mount,
  }) => {
    const component = await mount(story, {
      t0s: ['2025-02-01T00:00:00.000Z'],
    })
    const toT0 = component.getByTestId('jump-to-t0')
    await expect(toT0).toHaveAttribute('aria-disabled', 'true')
    await expect(toT0).toHaveAccessibleDescription(
      /^Outside the loaded rows: T0, /,
    )
    const before = await settledScrollTop(component)
    // Playwright does not click a button that says it is disabled
    await toT0.click({ force: true })
    expect(await settledScrollTop(component)).toBe(before)
  })

  for (const width of [300, 400, 560, 780, 1200]) {
    test(`stays on one row and cuts nothing at ${width}px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: 1400, height: 800 })
      const component = await mount(story, {
        selected: firstRow,
        width: `${width}px`,
      })
      await expect(component.getByTestId('jump-to-now')).toBeVisible()
      const layout = await component
        .getByTestId('table-status')
        .evaluate((status) => {
          const footer = status.parentElement!
          const bounds = footer.getBoundingClientRect()
          const parts = [...status.querySelectorAll('button, time, span')]
            .filter((part) => !part.closest('.tw\\:sr-only'))
            .map((part) => part.getBoundingClientRect())
            .filter((part) => part.width > 0)
          return {
            overflows:
              footer.scrollWidth > footer.clientWidth ||
              status.scrollWidth > status.clientWidth,
            outside: parts.filter(
              (part) =>
                part.left < bounds.left - 0.5 ||
                part.right > bounds.right + 0.5,
            ).length,
            rows: new Set(
              parts.map((part) => Math.round((part.top + part.bottom) / 2)),
            ).size,
            height: bounds.height,
          }
        })
      expect(layout.overflows).toBe(false)
      expect(layout.outside).toBe(0)
      expect(layout.height).toBeLessThanOrEqual(42)
      for (const id of ['jump-to-t0', 'jump-to-now', 'return-to-selected-date'])
        await expect(component.getByTestId(id)).toBeVisible()
    })
  }

  test('has no accessibility violations', async ({ mount, page }) => {
    const component = await mount(story, { selected: lastValue })
    await component.getByTestId('jump-to-t0').click()
    await expect(line(component, 't0')).toBeInViewport()
    await expectNoViolations(page)
  })
})
