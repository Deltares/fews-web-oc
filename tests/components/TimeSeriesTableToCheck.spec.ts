import { test, expect, type Locator, type Page } from '@playwright/test'
import { expectNoViolations } from './axe'
import { answerRequests, at, displayStory, mountDisplay } from './tableDisplay'

// "‹ 4 to check ›" in the status line of the time series table, and the
// marks of the days next to its rows. First with the story that has every
// kind of problem, then on the way a display has it: from what the web
// service answers.

const story = 'table/TimeSeriesTableToCheck/ToCheck'
const hour = 3_600_000
const start = Date.UTC(2025, 2, 1)
const timeOf = (row: number) => start + row * hour
/** T0 of the story */
const toCheckT0 = start + 40 * hour

type Mount = (story: string, props?: object) => Promise<Locator>

function viewport(component: Locator) {
  return component.locator('.ui-table__viewport')
}

function cellAt(component: Locator, time: number, series: string) {
  return component
    .locator(`tbody tr[data-row-id="${new Date(time).toISOString()}"]`)
    .locator(`td[data-column-id="${series}"]`)
}

const count = (component: Locator) => component.getByTestId('to-check-count')
/** What the count says: the words, or the numbers alone in a narrow table */
const countText = (component: Locator) =>
  count(component).locator('span:visible')
/** The field for the value of a cell that is edited */
const valueField = (cell: Locator) =>
  cell.locator('input[aria-label^="Value for"]')
/** The names of the marks, as a screen reader gets them */
const markNames = (component: Locator) =>
  marks(component).evaluateAll((items) =>
    items.map((item) => item.getAttribute('aria-label') ?? ''),
  )
const next = (component: Locator) => component.getByTestId('to-check-next')
const previous = (component: Locator) =>
  component.getByTestId('to-check-previous')
const stop = (component: Locator) => component.getByTestId('to-check-stop')
const marks = (component: Locator) =>
  component
    .getByRole('navigation', { name: 'Go to a day' })
    .locator('[data-mark]')

/** The row and the column of the cell that has the focus, or holds it */
function focusedCell(page: Page) {
  return page.evaluate(() => {
    const active = document.activeElement
    return {
      row: active?.closest<HTMLElement>('tr[data-row-id]')?.dataset.rowId,
      column:
        active?.closest<HTMLElement>('td[data-column-id]')?.dataset.columnId,
      tag: active?.tagName,
    }
  })
}

/** Scrolls as a user does: the table then stays where it is put */
async function scrollTo(component: Locator, scrollTop: number) {
  const view = viewport(component)
  await view.dispatchEvent('pointerdown')
  await view.evaluate((element, top) => (element.scrollTop = top), scrollTop)
  await expect
    .poll(() => view.evaluate((element) => Math.round(element.scrollTop)))
    .toBe(scrollTop)
}

/** A table that has opened, at its first row */
async function mountAtTop(mount: Mount, props: object = {}) {
  const component = await mount(story, props)
  await expect(count(component)).toBeVisible()
  await scrollTo(component, 0)
  return component
}

/** Whether a cell is in view: not under the header or the date column */
async function isInView(component: Locator, cell: Locator) {
  const box = (await cell.boundingBox())!
  const view = (await viewport(component).boundingBox())!
  const header = (await component.locator('thead').boundingBox())!
  const date = (await component
    .locator('tbody td[data-column-id="date"]')
    .first()
    .boundingBox())!
  return (
    box.x >= date.x + date.width - 1 &&
    box.x + box.width <= view.x + view.width + 1 &&
    box.y >= header.y + header.height - 1 &&
    box.y + box.height <= view.y + view.height + 1
  )
}

test.describe('the cells to check of the time series table', () => {
  test('counts a run of flags, a gap and a series flagged as a whole once', async ({
    mount,
    page,
  }) => {
    const component = await mountAtTop(mount)

    await expect(countText(component)).toHaveText(/5 to check/)
    await count(component).click()
    const menu = page.getByRole('menu')
    await expect(menu.getByTestId('to-check-kind-unsaved')).toHaveText(
      /Not saved\s*0/,
    )
    await expect(menu.getByTestId('to-check-kind-gap')).toHaveText(/Gaps\s*2/)
    // The run of 61 values, and the series of which every value has the flag
    await expect(menu.getByTestId('to-check-kind-unreliable')).toHaveText(
      /Unreliable\s*2/,
    )
    await expect(menu.getByTestId('to-check-kind-doubtful')).toHaveText(
      /Doubtful\s*1/,
    )
    await expect(menu.getByTestId('to-check-kind-comment')).toHaveText(
      /Comments\s*1/,
    )
    await expect(menu.getByTestId('to-check-kind-comment')).toHaveAttribute(
      'aria-checked',
      'false',
    )
    await expectNoViolations(page)
  })

  test('goes to the first cell of each problem in the order of time, then of column', async ({
    mount,
    page,
  }) => {
    const component = await mountAtTop(mount)
    const expected = [
      [
        'estimate',
        0,
        'Unreliable, Flow estimate [m³/s], 1 Mar, 00:00 to 4 Mar, 23:00',
      ],
      [
        'flow',
        10,
        'Unreliable, Flow simulated [m³/s], 1 Mar, 10:00 to 3 Mar, 22:00',
      ],
      ['rain', 20, 'Gap, Rain East [mm], 1 Mar, 20:00 to 1 Mar, 21:00'],
      // On the day of T0 the time alone
      ['tide', 27, 'Gap, Tide West [m], 03:00'],
      ['level', 30, 'Doubtful, Level North [m], 06:00 to 09:00'],
    ] as const

    for (const [position, [column, row, text]] of expected.entries()) {
      await next(component).click()
      await expect(stop(component)).toHaveText(text)
      await expect(countText(component)).toHaveText(`${position + 1} of 5`)
      await expect
        .poll(() => focusedCell(page))
        .toEqual({
          row: new Date(timeOf(row)).toISOString(),
          column,
          tag: 'TD',
        })
      expect(
        await isInView(component, cellAt(component, timeOf(row), column)),
      ).toBe(true)
    }

    // After the last it goes on with the first, and says so
    await next(component).click()
    await expect(stop(component)).toHaveText(
      `From the top again: ${expected[0][2]}`,
    )
    await expect(countText(component)).toHaveText('1 of 5')
    await previous(component).click()
    await expect(stop(component)).toHaveText(
      `From the end again: ${expected[4][2]}`,
    )
  })

  test('scrolls to a column that is out of view, next to the date column', async ({
    mount,
    page,
  }) => {
    const component = await mountAtTop(mount, { plain: 8 })
    const cell = cellAt(component, timeOf(27), 'tide')

    await scrollTo(component, 22 * 32)
    await next(component).click()
    await expect(stop(component)).toHaveText('Gap, Tide West [m], 03:00')
    await expect(cell).toBeFocused()
    expect(await isInView(component, cell)).toBe(true)
    await expect
      .poll(() => viewport(component).evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(100)

    // Back to a column that is now under the date column
    await next(component).click()
    await expect(stop(component)).toHaveText(/^Doubtful, Level North/)
    const level = cellAt(component, timeOf(30), 'level')
    await expect(level).toBeFocused()
    expect(await isInView(component, level)).toBe(true)
    // The arrow keys go on from the cell
    await page.keyboard.press('ArrowDown')
    await expect(cellAt(component, timeOf(31), 'level')).toBeFocused()
  })

  test('starts from the rows in view, and from the cell with the focus', async ({
    mount,
  }) => {
    const component = await mountAtTop(mount)

    // Row 24 is the first in view: the next problem below it
    await scrollTo(component, 24 * 32)
    await next(component).click()
    await expect(stop(component)).toHaveText('Gap, Tide West [m], 03:00')

    // From a cell the user went to
    await scrollTo(component, 12 * 32)
    await cellAt(component, timeOf(15), 'rain').click()
    await next(component).click()
    await expect(stop(component)).toHaveText(/^Gap, Rain East/)
    await cellAt(component, timeOf(15), 'rain').click()
    await previous(component).click()
    await expect(stop(component)).toHaveText(/^Unreliable, Flow simulated/)
  })

  test('goes down the table when the latest row is on top', async ({
    mount,
  }) => {
    const component = await mountAtTop(mount, { sort: 'descending' })

    // The first cell of a problem is the one that is shown first: its last
    await next(component).click()
    await expect(stop(component)).toHaveText(/^Unreliable, Flow estimate/)
    await expect(cellAt(component, timeOf(95), 'estimate')).toBeFocused()
    await next(component).click()
    await expect(stop(component)).toHaveText(/^Unreliable, Flow simulated/)
    await expect(cellAt(component, timeOf(70), 'flow')).toBeFocused()
    await next(component).click()
    await expect(stop(component)).toHaveText(/^Doubtful, Level North/)
    await expect(cellAt(component, timeOf(33), 'level')).toBeFocused()
  })

  test('steps with F8 and Shift+F8, also from a field that is edited', async ({
    mount,
    page,
  }) => {
    const component = await mountAtTop(mount)

    await page.keyboard.press('F8')
    await expect(stop(component)).toHaveText(/^Unreliable, Flow estimate/)
    await page.keyboard.press('F8')
    await expect(stop(component)).toHaveText(/^Unreliable, Flow simulated/)
    await page.keyboard.press('Shift+F8')
    await expect(stop(component)).toHaveText(/^Unreliable, Flow estimate/)
    await expect(next(component)).toHaveAttribute('aria-keyshortcuts', 'F8')

    await component.getByRole('button', { name: 'Edit data' }).click()
    await scrollTo(component, 0)
    const value = valueField(cellAt(component, timeOf(2), 'level'))
    await value.fill('9.5')
    await page.keyboard.press('F8')
    // Typing made a change that is not saved, one row above the field
    await expect(stop(component)).toHaveText(/^Unreliable, Flow simulated/)
    await expect(value).toHaveValue('9.5')
  })

  test('counts a change that is not saved and goes to its field', async ({
    mount,
    page,
  }) => {
    const component = await mountAtTop(mount)
    await component.getByRole('button', { name: 'Edit data' }).click()
    await scrollTo(component, 0)

    // Two cells that follow each other are one stop, also inside a run
    for (const row of [31, 32]) {
      await scrollTo(component, 26 * 32)
      await valueField(cellAt(component, timeOf(row), 'level')).fill('7')
    }
    await expect(countText(component)).toHaveText(/6 to check/)
    await scrollTo(component, 28 * 32)
    // The focus leaves the field: the step starts from the rows in view
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await next(component).click()
    await expect(stop(component)).toHaveText(
      'Doubtful, Level North [m], 06:00 to 09:00',
    )
    await next(component).click()
    await expect(stop(component)).toHaveText(
      'Not saved, Level North [m], 07:00 to 08:00',
    )
    await expect
      .poll(() => focusedCell(page))
      .toEqual({
        row: new Date(timeOf(31)).toISOString(),
        column: 'level',
        tag: 'INPUT',
      })
  })

  test('steps through the kinds that are chosen, and keeps the choice', async ({
    mount,
    page,
  }) => {
    const component = await mountAtTop(mount)

    await count(component).click()
    await page.getByTestId('to-check-kind-unreliable').click()
    await page.getByTestId('to-check-kind-comment').click()
    await page.keyboard.press('Escape')
    await expect(countText(component)).toHaveText(/4 to check/)
    await next(component).click()
    await expect(stop(component)).toHaveText(/^Gap, Rain East/)
    await next(component).click()
    await next(component).click()
    await next(component).click()
    await expect(stop(component)).toHaveText(
      'Comment, Rain East [mm], 3 Mar, 02:00',
    )
    expect(
      await page.evaluate(() =>
        localStorage.getItem('weboc-table-to-check-kinds'),
      ),
    ).toBe('["unsaved","gap","doubtful","comment"]')

    // Another table, later: the same kinds
    const later = await mountAtTop(mount)
    await expect(countText(later)).toHaveText(/4 to check/)
  })

  test('stays when every kind with a problem is switched off', async ({
    mount,
    page,
  }) => {
    const component = await mountAtTop(mount)

    await count(component).click()
    for (const kind of ['gap', 'unreliable', 'doubtful']) {
      await page.getByTestId(`to-check-kind-${kind}`).click()
    }
    await page.keyboard.press('Escape')
    await expect(countText(component)).toHaveText(/0 to check/)
    await expect(next(component)).toHaveAttribute('aria-disabled', 'true')
    // Not disabled, so that its hint can be read; a press does nothing
    await next(component).click({ force: true })
    await expect(stop(component)).toHaveText('')

    await count(component).click()
    await page.getByTestId('to-check-kind-gap').click()
    await page.keyboard.press('Escape')
    await expect(countText(component)).toHaveText(/2 to check/)
  })

  test('is not there when there is nothing to check', async ({ mount }) => {
    const component = await mount(story, { clean: true })

    await expect(component.getByTestId('jump-to-t0')).toBeVisible()
    await expect(component.getByTestId('table-to-check')).toHaveCount(0)
    await expect(marks(component)).not.toHaveCount(0)
    await expect(marks(component).locator('[data-strong]')).toHaveCount(0)
  })

  test('is not there for comments alone, until comments are chosen', async ({
    mount,
    page,
  }) => {
    const component = await mount(story, { commentOnly: true })
    await expect(component.getByTestId('jump-to-t0')).toBeVisible()
    await expect(component.getByTestId('table-to-check')).toHaveCount(0)

    await page.evaluate(() =>
      localStorage.setItem('weboc-table-to-check-kinds', '["gap","comment"]'),
    )
    const chosen = await mount(story, { commentOnly: true })
    await expect(countText(chosen)).toHaveText(/1 to check/)
  })

  test('says that it counts the loaded rows when more can be loaded', async ({
    mount,
    page,
  }) => {
    const component = await mountAtTop(mount, { loadMore: true })

    await expect(count(component)).toHaveAccessibleName(
      '5 to check, in the loaded rows. Choose what to check',
    )
    await count(component).click()
    await expect(page.getByRole('menu')).toContainText('in the loaded rows')
  })

  test('keeps T0, Now and the steps in a status line of 390 px', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 700 })
    const component = await mountAtTop(mount, { width: '390px' })
    const status = (await component.getByTestId('table-status').boundingBox())!

    for (const id of [
      'jump-to-t0',
      'jump-to-now',
      'to-check-previous',
      'to-check-count',
      'to-check-next',
    ]) {
      const item = component.getByTestId(id)
      await expect(item).toBeVisible()
      const box = (await item.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(status.x)
      expect(box.x + box.width).toBeLessThanOrEqual(status.x + status.width + 1)
      expect(box.y).toBeGreaterThanOrEqual(status.y - 1)
      expect(box.y + box.height).toBeLessThanOrEqual(
        status.y + status.height + 1,
      )
    }
    await expect(countText(component)).toHaveText('5')
    await next(component).click()
    await expect(countText(component)).toHaveText('1/5')
    // What the stop is, is still said
    await expect(stop(component)).toHaveText(/^Unreliable, Flow estimate/)
  })
})

test.describe('the marks of the days next to the rows of the table', () => {
  test('has a mark for each day, T0 and Now, in a margin left of the table', async ({
    mount,
    page,
  }) => {
    const component = await mountAtTop(mount)

    await expect(marks(component)).toHaveCount(6)
    const names = await markNames(component)
    const expected = [
      // The days next to the one of FEWS have a word
      /^Yesterday · 1 gap, 1 unreliable$/,
      /^Today · 1 gap, 1 doubtful · unreliable until 3 Mar$/,
      /^T0 · 2 Mar 2025, 16:00$/,
      /^Now · 2 Mar 2025, 16:20$/,
      // Where the run ends, with the time
      /^Mon 3 Mar · unreliable until 3 Mar, 22:00$/,
      // The series that is unreliable as a whole marks no day
      /^Tue 4 Mar · 24 rows$/,
    ]
    expect(names).toHaveLength(expected.length)
    expected.forEach((name, position) => expect(names[position]).toMatch(name))

    // Left of the table, not over its first column
    const table = (await viewport(component).boundingBox())!
    for (const mark of await marks(component).all()) {
      const box = (await mark.boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(table.x)
    }
    await expectNoViolations(page)
  })

  test('has a longer and thicker mark in the warning colour for a day with a problem', async ({
    mount,
  }) => {
    const component = await mountAtTop(mount)
    const line = (position: number) =>
      marks(component).nth(position).locator('span')
    const sizeOf = async (position: number) => {
      const box = (await line(position).boundingBox())!
      return { width: Math.round(box.width), height: Math.round(box.height) }
    }

    // Not while the pointer is on the marks: they are then longer
    const plain = await sizeOf(5)
    const strong = await sizeOf(0)
    expect(strong.width).toBeGreaterThan(plain.width)
    expect(strong.height).toBeGreaterThan(plain.height)
    const colourOf = (position: number) =>
      line(position).evaluate(
        (element) => getComputedStyle(element).backgroundColor,
      )
    expect(await colourOf(0)).not.toBe(await colourOf(5))
    expect(await colourOf(0)).toBe(await colourOf(1))
    // A day a run only goes on in has a mark as any other day
    expect(await sizeOf(4)).toEqual(plain)
  })

  test('names the problems of a day on hover and goes to the day on a press', async ({
    mount,
  }) => {
    const component = await mountAtTop(mount)

    await marks(component).nth(1).hover()
    await expect(
      component.locator('[data-name="ui-scroll-marks-label"]'),
    ).toHaveText(/^Today\s*1 gap, 1 doubtful · unreliable until 3 Mar$/)
    await marks(component).nth(4).click()
    const row = component.locator(
      `tbody tr[data-row-id="${new Date(timeOf(48)).toISOString()}"]`,
    )
    await expect(row).toBeInViewport()
    // Directly below the header
    const header = (await component.locator('thead').boundingBox())!
    await expect
      .poll(async () =>
        Math.round((await row.boundingBox())!.y - header.y - header.height),
      )
      .toBeLessThan(3)
  })

  test('marks the day of a change that is not saved', async ({ mount }) => {
    const component = await mountAtTop(mount)
    await component.getByRole('button', { name: 'Edit data' }).click()
    await scrollTo(component, 80 * 32)
    await valueField(cellAt(component, timeOf(84), 'level')).fill('7')

    await expect(marks(component).nth(5)).toHaveAccessibleName(
      /^Tue 4 Mar · 1 not saved$/,
    )
    await expect(marks(component).nth(5).locator('[data-strong]')).toHaveCount(
      1,
    )
  })

  test('follows the order of the rows when the latest row is on top', async ({
    mount,
  }) => {
    const component = await mountAtTop(mount, { sort: 'descending' })

    const names = await markNames(component)
    const expected = [
      /^Tue 4 Mar · 24 rows$/,
      // The run is shown first on the day it ends
      /^Mon 3 Mar · 1 unreliable$/,
      /^Today · 1 gap, 1 doubtful · unreliable from 1 Mar$/,
      /^Now · /,
      /^T0 · /,
      /^Yesterday · 1 gap · unreliable from 1 Mar, 10:00$/,
    ]
    expect(names).toHaveLength(expected.length)
    expected.forEach((name, position) => expect(names[position]).toMatch(name))
  })

  test('names a day of another year with its year, until FEWS answers late', async ({
    mount,
  }) => {
    const component = await mountAtTop(mount, {
      fewsTime: Date.UTC(2026, 0, 15, 12),
    })

    // Now is not among the rows, so it has no mark
    await expect(marks(component)).toHaveCount(5)
    await expect(marks(component).nth(0)).toHaveAccessibleName(
      /^Sat, 1 Mar 2025 · /,
    )
    await expect(marks(component).nth(4)).toHaveAccessibleName(
      /^Tue, 4 Mar 2025 · 24 rows$/,
    )

    await component.update({ fewsTime: toCheckT0 })

    await expect(marks(component).nth(0)).toHaveAccessibleName(/^Yesterday · /)
    await expect(marks(component).nth(1)).toHaveAccessibleName(/^Today · /)
    await expect(marks(component).nth(5)).toHaveAccessibleName(
      /^Tue 4 Mar · 24 rows$/,
    )
  })

  test('moves Today on when the time of FEWS passes midnight', async ({
    mount,
    page,
  }) => {
    await page.clock.install()
    const component = await mountAtTop(mount, {
      fewsTime: Date.UTC(2025, 2, 2, 23, 58),
    })
    const named = (name: RegExp) =>
      marks(component).and(page.getByRole('button', { name }))
    await expect(named(/^Today · 1 gap, 1 doubtful/)).toHaveCount(1)

    await page.clock.fastForward('03:00')

    await expect(named(/^Sat 1 Mar · /)).toHaveCount(1)
    await expect(named(/^Yesterday · 1 gap, 1 doubtful/)).toHaveCount(1)
    await expect(named(/^Today · unreliable until 3 Mar/)).toHaveCount(1)
  })

  test('has no marks and no margin for a table that does not scroll', async ({
    mount,
  }) => {
    const component = await mount(story, { days: 0.5 })

    await expect(count(component)).toBeVisible()
    await expect(marks(component)).toHaveCount(0)
    const panel = (await component.locator('.ui-table-panel').boundingBox())!
    const table = (await viewport(component).boundingBox())!
    expect(Math.round(table.x - panel.x)).toBeLessThan(3)

    const scrolling = await mount(story, { days: 4 })
    await expect(marks(scrolling)).not.toHaveCount(0)
    const wide = (await scrolling.locator('.ui-table-panel').boundingBox())!
    const narrow = (await viewport(scrolling).boundingBox())!
    expect(Math.round(narrow.x - wide.x)).toBeGreaterThanOrEqual(24)
  })

  test('has months for rows of a day over a year, not hundreds of days', async ({
    mount,
  }) => {
    const component = await mount(story, { days: 300, step: 24 })

    await expect(count(component)).toBeVisible()
    const names = await markNames(component)
    expect(names.filter((name) => /^(T0|Now) /.test(name))).toHaveLength(2)
    expect(names.length).toBeLessThanOrEqual(12)
    expect(names[0]).toMatch(/^Mar 2025 · /)
    expect(names.at(-1)).toMatch(/^Dec 2025 · /)
  })
})

test.describe('the cells to check in the table of a display', () => {
  // The latest row is on top: the first cell of a problem is its last time.
  // Five unreliable values in a row; in another series two times without a
  // value and two times without an event; a time that was due in a third.
  const stops = [
    [/^Gap, Rainfall/, 21, 'rainfall'],
    [/^Gap, Index/, 12, 'index'],
    [/^Gap, Rainfall/, 11, 'rainfall'],
    [/^Unreliable, Level North/, 9, 'level-north'],
  ] as const

  test('counts what the web service answers and goes to it', async ({
    mount,
    page,
  }) => {
    const component = await mountDisplay(mount, page)

    await expect(countText(component)).toHaveText(/4 to check/)
    await scrollTo(component, 0)
    for (const [position, [text, row, series]] of stops.entries()) {
      await next(component).click()
      await expect(stop(component)).toHaveText(text)
      await expect(countText(component)).toHaveText(`${position + 1} of 4`)
      const cell = cellAt(component, at(row), series)
      await expect(cell).toBeFocused()
      expect(await isInView(component, cell)).toBe(true)
      // The cell is pointed out for a moment
      expect(
        await cell.evaluate((element) => element.getAnimations().length),
      ).toBeGreaterThan(0)
    }
    await next(component).click()
    await expect(stop(component)).toHaveText(/^From the top again: Gap/)
  })

  test('goes to a column that is out of view in a display of 390 px', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 700 })
    const component = await mountDisplay(mount, page, {}, { width: '390px' })

    await scrollTo(component, 0)
    for (const id of ['jump-to-now', 'to-check-previous', 'to-check-next']) {
      await expect(component.getByTestId(id)).toBeInViewport({ ratio: 1 })
    }
    await expect(countText(component)).toHaveText('4')
    // The last column, then the first one again: both next to the date
    await page.keyboard.press('F8')
    await page.keyboard.press('F8')
    const last = cellAt(component, at(12), 'index')
    await expect(last).toBeFocused()
    expect(await isInView(component, last)).toBe(true)
    await page.keyboard.press('F8')
    await page.keyboard.press('F8')
    const first = cellAt(component, at(9), 'level-north')
    await expect(first).toBeFocused()
    expect(await isInView(component, first)).toBe(true)
    await expect(countText(component)).toHaveText('4/4')
    await page.keyboard.press('Shift+F8')
    await expect(cellAt(component, at(11), 'rainfall')).toBeFocused()
  })

  test('steps through the kinds that are chosen', async ({ mount, page }) => {
    const component = await mountDisplay(mount, page)

    await count(component).click()
    await expect(page.getByTestId('to-check-kind-gap')).toHaveText(/Gaps\s*3/)
    await expect(page.getByTestId('to-check-kind-comment')).toHaveText(
      /Comments\s*1/,
    )
    await page.getByTestId('to-check-kind-gap').click()
    await page.getByTestId('to-check-kind-comment').click()
    await page.keyboard.press('Escape')
    await expect(countText(component)).toHaveText(/2 to check/)
    await scrollTo(component, 0)
    await next(component).click()
    await expect(stop(component)).toHaveText(/^Unreliable, Level North/)
    await next(component).click()
    await expect(stop(component)).toHaveText(/^Comment, Level North/)
    await expect(cellAt(component, at(3), 'level-north')).toBeFocused()
  })

  test('is not there when the web service has nothing to check', async ({
    mount,
    page,
  }) => {
    await answerRequests(page, {
      'level-north': 'plain',
      'level-south': 'plain',
      rainfall: 'plain',
      index: 'plain',
    })
    const component = await mount(displayStory)

    await expect(cellAt(component, at(14), 'index')).toHaveText('1.14')
    await expect(component.getByTestId('jump-to-now')).toBeVisible()
    await expect(component.getByTestId('table-to-check')).toHaveCount(0)
    await page.keyboard.press('F8')
    await expect(component.locator('td:focus')).toHaveCount(0)
  })

  test('marks the days of the rows, and the day with the problems', async ({
    mount,
    page,
  }) => {
    const component = await mountDisplay(mount, page)

    // 30 hours from midnight UTC: two days, or three in a zone east of it
    const names = await markNames(component)
    const days = names.filter((name) => !name.startsWith('Now'))
    expect(days.length).toBeGreaterThanOrEqual(2)
    expect(days.length).toBeLessThanOrEqual(3)
    expect(names.filter((name) => name.startsWith('Now'))).toHaveLength(1)
    await expect(marks(component).locator('[data-strong]')).not.toHaveCount(0)
    expect(names.join(' ')).toMatch(/\d gaps?/)
    expect(names.join(' ')).toContain('1 unreliable')
  })
})

test.describe('the stop of the cells to check', () => {
  test('stays the same stop when earlier rows are loaded', async ({
    mount,
    page,
  }) => {
    const component = await mountAtTop(mount)

    await next(component).click()
    await next(component).click()
    await expect(countText(component)).toHaveText('2 of 5')
    const text =
      'Unreliable, Flow simulated [m³/s], 1 Mar, 10:00 to 3 Mar, 22:00'
    await expect(stop(component)).toHaveText(text)

    // A day of rows before the first one: every row gets another number
    await page.getByTestId('earlier').click()
    await expect
      .poll(() =>
        viewport(component).evaluate((element) => element.scrollHeight),
      )
      .toBeGreaterThan(110 * 32)
    await expect(countText(component)).toHaveText('2 of 5')
    await expect(stop(component)).toHaveText(text)
  })
})

test.describe('the kinds to check that the browser kept', () => {
  for (const kept of ['5', '{"a":1}', 'null', '"gap"', 'not json']) {
    test(`are the usual ones when the browser kept ${kept}`, async ({
      mount,
      page,
    }) => {
      await page.addInitScript(
        (value) => localStorage.setItem('weboc-table-to-check-kinds', value),
        kept,
      )
      const component = await mountAtTop(mount)

      await expect(countText(component)).toHaveText(/5 to check/)
      await expect(
        component.locator('tbody tr[data-row-id]').first(),
      ).toBeVisible()
    })
  }

  test('are the usual ones when the browser keeps nothing', async ({
    mount,
    page,
  }) => {
    // As a browser in which storage is blocked, for what the table keeps:
    // the page of the stories itself needs its storage
    await page.addInitScript(() => {
      const { getItem, setItem } = Storage.prototype
      const refuse = (key: string) => {
        if (!key.startsWith('weboc-table-')) return
        throw new DOMException('Storage is blocked', 'SecurityError')
      }
      Storage.prototype.getItem = function (key) {
        refuse(key)
        return getItem.call(this, key)
      }
      Storage.prototype.setItem = function (key, value) {
        refuse(key)
        setItem.call(this, key, value)
      }
    })
    const component = await mountAtTop(mount)

    await expect(countText(component)).toHaveText(/5 to check/)
    // The choice still works, for as long as the page is open
    await count(component).click()
    await page.getByTestId('to-check-kind-unreliable').click()
    await page.keyboard.press('Escape')
    await expect(countText(component)).toHaveText(/3 to check/)
  })
})

test.describe('the marks of days in which many series are in a run', () => {
  test('counts the runs that go on, in a card that stays in the table', async ({
    mount,
  }) => {
    const component = await mountAtTop(mount, { runs: 40 })

    await marks(component).nth(1).hover()
    const card = component.locator('[data-name="ui-scroll-marks-label"]')
    await expect(card).toHaveText(
      /^Today\s*1 gap, 1 doubtful · 41 unreliable go on, until 3 Mar$/,
    )
    const cardBox = (await card.boundingBox())!
    const tableBox = (await viewport(component).boundingBox())!
    expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(
      tableBox.x + tableBox.width,
    )
    expect(cardBox.width).toBeLessThanOrEqual(320)
    // What a screen reader gets is as short
    for (const name of await markNames(component)) {
      expect(name.length).toBeLessThan(120)
    }
  })
})

test.describe('F8 on a page with more than the table', () => {
  test('leaves a field outside the table alone', async ({ mount, page }) => {
    const component = await mountAtTop(mount)
    const field = page.getByTestId('outside-field')

    await field.focus()
    await page.keyboard.press('F8')
    await page.keyboard.press('Shift+F8')

    await expect(field).toBeFocused()
    await expect(stop(component)).toHaveText('')
    await expect(countText(component)).toHaveText(/5 to check/)
  })

  test('steps in the first table, and in the table with the focus', async ({
    mount,
    page,
  }) => {
    const component = await mount(story, { second: true, height: '700px' })
    const stops = component.getByTestId('to-check-stop')
    await expect(stops).toHaveCount(2)
    await expect(component.getByTestId('to-check-count').nth(1)).toBeVisible()

    // The focus is in neither
    await page.keyboard.press('F8')
    // The table opens at Now: the step may go round to the first problem
    await expect(stops.nth(0)).toHaveText(/Unreliable, Flow estimate/)
    await expect(stops.nth(1)).toHaveText('')

    // A cell of the second table has the focus
    await component
      .locator('.table-container')
      .nth(1)
      .locator('tbody td[data-column-id="level"]')
      .first()
      .click()
    await page.keyboard.press('F8')
    await expect(stops.nth(1)).not.toHaveText('')
    await expect(stops.nth(0)).toHaveText(/Unreliable, Flow estimate/)
  })
})

test.describe('the marks of a table with a note above its rows', () => {
  test('puts the first row of the day directly below the header', async ({
    mount,
  }) => {
    const component = await mountAtTop(mount, { loadMore: true })
    await scrollTo(component, 0)
    await expect(component.getByTestId('table-edge-top')).toBeVisible()

    await marks(component).nth(4).click()
    const row = component.locator(
      `tbody tr[data-row-id="${new Date(timeOf(48)).toISOString()}"]`,
    )
    await expect(row).toBeInViewport()
    const header = (await component.locator('thead').boundingBox())!
    await expect
      .poll(async () =>
        Math.round((await row.boundingBox())!.y - header.y - header.height),
      )
      .toBe(0)
  })
})

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`the mark of a day with a problem, ${colorScheme}`, () => {
    test.use({ colorScheme })

    test('has a contrast of 3:1 with the margin, in view and out of view', async ({
      mount,
    }) => {
      const component = await mountAtTop(mount)
      // What is drawn: the colour through its opacity, on the margin
      const contrastOf = (mark: Locator) =>
        mark.locator('span').evaluate((line) => {
          const rgba = (colour: string) => {
            const canvas = document.createElement('canvas')
            canvas.width = canvas.height = 1
            const context = canvas.getContext('2d')!
            context.fillStyle = colour
            context.fillRect(0, 0, 1, 1)
            return [...context.getImageData(0, 0, 1, 1).data]
          }
          const gutter = document.querySelector('.ui-table__gutter')!
          const surface = rgba(getComputedStyle(gutter).backgroundColor)
          const style = getComputedStyle(line)
          const colour = rgba(style.backgroundColor)
          const alpha = (colour[3] / 255) * Number(style.opacity)
          const luminance = (values: number[]) => {
            const [r, g, b] = values.map((value) => {
              const part = value / 255
              return part <= 0.04045
                ? part / 12.92
                : ((part + 0.055) / 1.055) ** 2.4
            })
            return 0.2126 * r + 0.7152 * g + 0.0722 * b
          }
          const drawn = [0, 1, 2].map(
            (index) => colour[index] * alpha + surface[index] * (1 - alpha),
          )
          const [light, dark] = [luminance(drawn), luminance(surface)].sort(
            (a, b) => b - a,
          )
          return (light + 0.05) / (dark + 0.05)
        })
      const strong = marks(component).filter({
        has: component.page().locator('[data-strong]'),
      })
      const inView = strong.and(component.locator('[data-in-view]')).first()
      const outOfView = strong
        .and(component.locator(':not([data-in-view])'))
        .first()
      await expect(inView).toBeVisible()
      await expect(outOfView).toBeVisible()
      // The marks fade to what they are
      await component.page().waitForTimeout(300)

      expect(await contrastOf(inView)).toBeGreaterThanOrEqual(3)
      expect(await contrastOf(outOfView)).toBeGreaterThanOrEqual(3)
    })
  })
}
