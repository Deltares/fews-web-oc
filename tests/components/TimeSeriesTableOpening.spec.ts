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
    // The last row does not have that time
    await expect(row(component, lastRow)).toHaveAttribute(
      'aria-selected',
      'false',
    )
    const back = component.getByTestId('return-to-selected-date')
    await expect(back).toHaveAttribute('aria-disabled', 'true')
  })

  test('marks no row for a selected time in a gap of the rows', async ({
    mount,
  }) => {
    // Rows every ten minutes, with none for six hours after T0
    const component = await mount(story, {
      gapHours: 6,
      selected: '2025-03-04T16:00:00.000Z',
    })
    // It still opens there
    await expect(row(component, t0)).toBeInViewport()
    await expect(
      component.locator('tbody tr[aria-selected="true"]'),
    ).toHaveCount(0)
  })

  test('marks the row for a selected time within half a step of it', async ({
    mount,
  }) => {
    const component = await mount(story, {
      gapHours: 6,
      selected: '2025-03-04T13:05:00.000Z',
    })
    await expect(row(component, t0)).toHaveAttribute('aria-selected', 'true')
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

/** The texts of dates and values that a label of a line is drawn over */
function coveredByLabel(component: Locator, lineId: 't0' | 'now') {
  return component.evaluate((element, lineId) => {
    const label = element
      .querySelector(`[data-testid="table-time-line-label-${lineId}"]`)!
      .getBoundingClientRect()
    const viewport = element
      .querySelector('.ui-table__viewport')!
      .getBoundingClientRect()
    const dateColumn = element
      .querySelector('tbody td[data-column-id="date"]')!
      .getBoundingClientRect()
    // Every cell that is drawn: dates, values, dashes and editors
    const texts = [
      ...element.querySelectorAll(
        'tbody .table-date-value, tbody .value, tbody input, tbody select',
      ),
    ]
    const covered = texts.filter((text) => {
      const bounds = text.getBoundingClientRect()
      // Scrolled sideways, values are under the date column: not drawn
      const isDrawn =
        text.matches('.table-date-value') || bounds.left >= dateColumn.right
      return (
        isDrawn &&
        bounds.left < label.right &&
        bounds.right > label.left &&
        bounds.top < label.bottom &&
        bounds.bottom > label.top
      )
    }).length
    return {
      covered,
      visible:
        label.width > 0 &&
        label.left >= viewport.left &&
        label.right <= viewport.right,
    }
  }, lineId)
}

function scrollSideways(component: Locator, left: number) {
  return component
    .locator('.ui-table__viewport')
    .evaluate((element, left) => (element.scrollLeft = left), left)
}

test.describe('lines of T0 and Now in the time series table', () => {
  for (const sort of ['descending', 'ascending'] as const) {
    test(`marks T0 and Now between the rows, ${sort}`, async ({ mount }) => {
      const component = await mount(story, { sort })
      // The line is on the side of the earlier rows
      const edge = sort === 'descending' ? 'bottom' : 'top'

      await expect(line(component, 'now')).toBeInViewport()
      await expect(
        component.getByTestId('table-time-line-label-now'),
      ).toHaveAttribute('data-label', 'Now')
      await expect
        .poll(() => distanceToRow(component, 'now', rowAfterNow, edge))
        .toBeLessThanOrEqual(1.5)

      await component.getByTestId('jump-to-t0').click()
      await expect(line(component, 't0')).toBeInViewport()
      await expect(
        component.getByTestId('table-time-line-label-t0'),
      ).toHaveAttribute('data-label', 'T0')
      await expect
        .poll(() => distanceToRow(component, 't0', t0, edge))
        .toBeLessThanOrEqual(1.5)
    })
  }

  test('the line is as wide as the table in view, also scrolled sideways', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 700, height: 700 })
    const component = await mount(story)
    const viewport = component.locator('.ui-table__viewport')
    const widths = async () => ({
      line: (await line(component, 'now').boundingBox())!.width,
      view: await viewport.evaluate((element) => element.clientWidth),
      // The line must not make the table scroll further than its columns
      scroll: await viewport.evaluate((element) => element.scrollWidth),
      table: await viewport.evaluate(
        (element) => element.querySelector('table')!.offsetWidth,
      ),
    })

    await expect.poll(async () => (await widths()).line).toBeGreaterThan(600)
    let measured = await widths()
    expect(measured.line).toBe(measured.view)
    expect(measured.scroll).toBe(measured.table)

    await scrollSideways(component, 400)
    await expect(line(component, 'now')).toBeInViewport({ ratio: 1 })
    measured = await widths()
    expect(measured.line).toBe(measured.view)
  })

  test('the labels are in the date column and cover no date and no value', async ({
    mount,
  }) => {
    const component = await mount(story)
    await component.getByTestId('jump-to-t0').click()
    await expect(line(component, 't0')).toBeInViewport()
    for (const scrollLeft of [0, 400]) {
      await scrollSideways(component, scrollLeft)
      await expect
        .poll(() => coveredByLabel(component, 't0'))
        .toEqual({ covered: 0, visible: true })
    }
    // In the date column, which stays in view
    const label = (await component
      .getByTestId('table-time-line-label-t0')
      .boundingBox())!
    const date = (await row(component, t0)
      .locator('td[data-column-id="date"]')
      .boundingBox())!
    expect(label.x).toBeGreaterThanOrEqual(date.x)
    expect(label.x + label.width).toBeLessThanOrEqual(date.x + date.width)
  })

  test('the label of a line at the first row covers nothing', async ({
    mount,
  }) => {
    const component = await mount(story, {
      sort: 'ascending',
      t0s: [firstRow],
      selected: firstRow,
    })
    await expect(row(component, firstRow)).toBeInViewport()
    for (const scrollLeft of [0, 400]) {
      await scrollSideways(component, scrollLeft)
      await expect
        .poll(() => coveredByLabel(component, 't0'))
        .toEqual({ covered: 0, visible: true })
    }
  })

  test('the labels cover nothing with rows for touch', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 420, height: 700 })
    const component = await mount(story, { density: 'touch', width: '400px' })
    await expect(line(component, 'now')).toBeInViewport()
    for (const scrollLeft of [0, 300]) {
      await scrollSideways(component, scrollLeft)
      await expect
        .poll(() => coveredByLabel(component, 'now'))
        .toEqual({ covered: 0, visible: true })
    }
  })

  test('the lines keep their labels while a series is edited', async ({
    mount,
  }) => {
    const component = await mount(story, { editable: true, selected: t0 })
    await expect(row(component, t0)).toBeInViewport()
    await component
      .locator('thead th[data-column-id="ntu-alpha-hindcast"]')
      .getByRole('button', { name: /^Edit / })
      .click()
    await expect(component.getByPlaceholder('value').first()).toBeVisible()

    // Not by colour alone: each line says which it is
    await expect(line(component, 't0')).toBeInViewport()
    await expect(
      component.getByTestId('table-time-line-label-t0'),
    ).toHaveAttribute('data-label', 'T0')
    await expect
      .poll(() => coveredByLabel(component, 't0'))
      .toEqual({ covered: 0, visible: true })
  })

  test('the time of a line is in the tooltip of its label', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    await component.getByTestId('table-time-line-label-now').hover()
    await expect(page.getByRole('tooltip')).toHaveText(/^Now, .*\d\d:18$/)
  })

  test('says in the row where the line is, for a screen reader', async ({
    mount,
  }) => {
    const component = await mount(story)
    const date = (id: string) =>
      row(component, id).locator('td[data-column-id="date"]')
    await expect(
      date(rowAfterNow).getByRole('img', { name: /^from Now \d\d:\d\d$/ }),
    ).toHaveCount(1)
    await expect(line(component, 'now')).toHaveAttribute('aria-hidden', 'true')
    await component.getByTestId('jump-to-t0').click()
    await expect(
      date(t0).getByRole('img', { name: /^from T0 \d\d:\d\d$/ }),
    ).toHaveCount(1)
    // A name, not text: copying the cell gives the date alone
    await expect(date(t0)).toHaveText(/^\d+ \w+ \d{4}, \d\d:\d\d$/)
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
    const note = component.getByRole('img', { name: /^from Now/ })
    await expect(note).toHaveCount(1)
    const before = await note.getAttribute('aria-label')
    await page.clock.fastForward(11 * 60_000)
    await expect(note).not.toHaveAttribute('aria-label', before!)
    await expect
      .poll(() =>
        distanceToRow(component, 'now', '2025-03-05T13:30:00.000Z', 'bottom'),
      )
      .toBeLessThanOrEqual(1.5)
  })
})

/** Scrolls as a user does, and waits until the table has stopped */
async function scrollByUser(component: Locator, deltaY: number) {
  // Over the table, and not on a row outside the view: that scrolls to it
  await component.locator('thead').hover()
  await component.page().mouse.wheel(0, deltaY)
  return settledScrollTop(component)
}

function rowCount(component: Locator) {
  return component.getByTestId('table-status-row-count')
}

test.describe('a time series table the user has scrolled', () => {
  test('opens at Now when FEWS gives its time after the table is made', async ({
    mount,
  }) => {
    const component = await mount(story, { lateTime: true })
    // Until then the clock of this computer says nothing: the last value
    await expect(row(component, lastValue)).toBeInViewport()

    await component.getByTestId('server-time').click()
    await expect(row(component, rowAfterNow)).toBeInViewport()
    await expect(line(component, 'now')).toBeInViewport()
  })

  test('stays where it is when more series arrive', async ({ mount }) => {
    const component = await mount(story)
    await expect(row(component, rowAfterNow)).toBeInViewport()
    const before = await scrollByUser(component, -2000)

    await component.getByTestId('add-series').click()
    // Their values are in the table: it has been filled again
    await expect(
      component.locator('tbody td[data-column-id="member-2"] .value').first(),
    ).toBeAttached()
    await component.page().waitForTimeout(300)
    expect(await settledScrollTop(component)).toBe(before)
    await expect(row(component, rowAfterNow)).toHaveCount(0)
  })

  test('opens again for a display with other series', async ({ mount }) => {
    const component = await mount(story)
    await expect(row(component, rowAfterNow)).toBeInViewport()
    await scrollByUser(component, -2000)
    await expect(row(component, rowAfterNow)).toHaveCount(0)

    await component.getByTestId('other-display').click()
    await expect(
      component.locator('thead th[data-column-id="other-ntu-alpha-forecast"]'),
    ).toBeVisible()
    await expect(row(component, rowAfterNow)).toBeInViewport()
  })

  for (const sort of ['descending', 'ascending'] as const) {
    test(`keeps its rows in place when a refresh adds rows above them, ${sort}`, async ({
      mount,
    }) => {
      const component = await mount(story, { sort })
      await expect(row(component, rowAfterNow)).toBeInViewport()
      await scrollByUser(component, -160)
      const top = async () =>
        (await row(component, rowAfterNow).boundingBox())!.y
      await expect(row(component, rowAfterNow)).toBeInViewport()
      const before = await top()

      // A day of rows more at both ends: 144 of them above the view
      await component.getByTestId('add-rows').click()
      await expect(rowCount(component)).toContainText('1440')
      await settledScrollTop(component)
      expect(await top()).toBe(before)
    })
  }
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

function scrollLeft(component: Locator) {
  return component
    .locator('.ui-table__viewport')
    .evaluate((element) => element.scrollLeft)
}

/** Hides the table as another tab of the display does, and shows it again */
async function hideAndShow(
  component: Locator,
  meanwhile?: () => Promise<void>,
) {
  await component.getByTestId('hide').click()
  await expect(component.locator('.ui-table__viewport')).toBeHidden()
  await meanwhile?.()
  await component.getByTestId('show').click()
  await expect(component.locator('.ui-table__viewport')).toBeVisible()
}

/** Waits until the table stands at a position: it is put back after it is shown */
function expectScrollTop(component: Locator, expected: number) {
  return expect.poll(() => scrollTop(component)).toBe(expected)
}

/** The rows that are in the page; a virtual table has only those in view */
function renderedRows(component: Locator) {
  return component.locator('tbody tr[data-row-id]')
}

interface TableSeen {
  addedRows: number
  framesAtTop: number
}

/**
 * Watches the table from now on: the rows that are put in the page, and for
 * how many frames it stood at its first row while it could be seen
 */
async function watchTable(component: Locator) {
  const viewport = component.locator('.ui-table__viewport')
  await viewport.evaluate((element) => {
    const seen: TableSeen = { addedRows: 0, framesAtTop: 0 }
    Object.assign(globalThis, { tableSeen: seen })
    new MutationObserver((changes) => {
      for (const change of changes) {
        for (const node of change.addedNodes) {
          if (node instanceof HTMLElement && node.dataset.rowId) {
            seen.addedRows++
          }
        }
      }
    }).observe(element, { childList: true, subtree: true })
    const frame = () => {
      if (element.clientHeight > 0 && element.scrollTop === 0) {
        seen.framesAtTop++
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  return () =>
    viewport.evaluate(
      () => (globalThis as unknown as { tableSeen: TableSeen }).tableSeen,
    )
}

test.describe('a time series table that was hidden and is shown again', () => {
  test('stands where the user left it, also sideways', async ({ mount }) => {
    const component = await mount(story, { width: '500px', loadMore: true })
    await expect(row(component, rowAfterNow)).toBeInViewport()
    await component.locator('thead').hover()
    await component.page().mouse.wheel(300, 0)
    const before = await scrollByUser(component, -2000)
    const left = await scrollLeft(component)
    expect(left).toBeGreaterThan(0)
    const loaded = await component.getByTestId('load-more-count').textContent()

    await hideAndShow(component)
    await expectScrollTop(component, before)
    expect(await scrollLeft(component)).toBe(left)
    await expect(row(component, rowAfterNow)).toHaveCount(0)
    // Standing at 0 for a moment did not ask for older or newer rows
    await expect(component.getByTestId('load-more-count')).toHaveText(loaded!)

    // And it is still the table of the user: a refresh leaves it there
    await component.getByTestId('refresh').click()
    await expect(component.getByTestId('refresh-count')).toHaveText('1')
    await component.page().waitForTimeout(700)
    await expectScrollTop(component, before)
  })

  test('opens at Now again when the user had not moved it', async ({
    mount,
  }) => {
    const component = await mount(story, { loadMore: true })
    await expect(row(component, rowAfterNow)).toBeInViewport()
    const before = await settledScrollTop(component)

    await hideAndShow(component)
    await expectScrollTop(component, before)
    await expect(row(component, rowAfterNow)).toBeInViewport()
    await expect(line(component, 'now')).toBeInViewport()
    await expect(component.getByTestId('load-more-count')).toHaveText('0')

    // Still not moved by the user: it opens there once more
    await hideAndShow(component)
    await expectScrollTop(component, before)
  })

  test('stays where it is while it is being edited', async ({ mount }) => {
    const component = await mount(story, { editable: true })
    await expect(row(component, rowAfterNow)).toBeInViewport()
    const before = await settledScrollTop(component)
    expect(before).toBeGreaterThan(0)
    await component
      .getByRole('button', { name: 'Edit data', exact: true })
      .click()
    await expect(component.getByPlaceholder('value').first()).toBeVisible()
    const editing = await settledScrollTop(component)
    expect(editing).toBeGreaterThan(0)

    await hideAndShow(component)
    await expectScrollTop(component, editing)
    await expect(row(component, rowAfterNow)).toBeInViewport()
  })

  test('puts only the rows in view in the page when it is shown', async ({
    mount,
  }) => {
    const component = await mount(story)
    await expect(row(component, rowAfterNow)).toBeInViewport()
    const before = await scrollByUser(component, -1000)
    const inView = await renderedRows(component).count()
    expect(inView).toBeLessThan(60)

    const seen = await watchTable(component)
    await hideAndShow(component)
    await component.page().waitForTimeout(800)
    // Not all 1152 of them: a row that is not drawn has no height to go by
    expect((await seen()).addedRows).toBeLessThanOrEqual(2 * inView)
    await expectScrollTop(component, before)
    await expect(renderedRows(component)).toHaveCount(inView)
  })

  test('stands at its last row at once in a panel that got taller', async ({
    mount,
  }) => {
    const component = await mount(story, { sort: 'ascending' })
    await expect(row(component, rowAfterNow)).toBeInViewport()
    await scrollByUser(component, 100_000)
    await expect(row(component, lastRow)).toBeInViewport()

    const seen = await watchTable(component)
    await hideAndShow(component, () => component.getByTestId('taller').click())
    await expect(row(component, lastRow)).toBeInViewport()
    // Where it stood no longer exists: it does not wait there for it
    expect((await seen()).framesAtTop).toBeLessThanOrEqual(5)
    await expect(row(component, firstRow)).toHaveCount(0)
  })

  test('opens at a time that was selected while it was hidden', async ({
    mount,
  }) => {
    const component = await mount(story)
    await expect(row(component, rowAfterNow)).toBeInViewport()
    await expect(row(component, t0)).toHaveCount(0)

    await hideAndShow(component, () =>
      component.getByTestId('select-t0').click(),
    )
    await expect(row(component, t0)).toBeInViewport()
  })

  // The rows arrive while the table is hidden, or just when it is shown
  for (const sort of ['descending', 'ascending'] as const) {
    for (const wait of [600, 150, 0]) {
      test(`has the same row under the eyes when rows were added ${wait} ms before it is shown, ${sort}`, async ({
        mount,
      }) => {
        const component = await mount(story, { sort })
        await expect(row(component, rowAfterNow)).toBeInViewport()
        await scrollByUser(component, -160)
        const top = async () =>
          (await row(component, rowAfterNow).boundingBox())!.y
        await expect(row(component, rowAfterNow)).toBeInViewport()
        const before = await top()

        // A day of rows more at both ends: 144 of them above the view
        await hideAndShow(component, async () => {
          await component.getByTestId('add-rows').click()
          await expect(component.getByTestId('refresh-count')).toHaveText('1')
          await component.page().waitForTimeout(wait)
        })
        await expect(rowCount(component)).toContainText('1440')
        await expect(row(component, rowAfterNow)).toBeInViewport()
        await expect.poll(top).toBe(before)
      })
    }
  }
})
