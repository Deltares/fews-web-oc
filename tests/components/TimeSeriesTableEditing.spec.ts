import { test, expect, type Locator, type Page } from '@playwright/test'

// Editing in the time series table: the order of the rows after a row is
// inserted, a new row without a value, and a series that is saved while
// another one is still edited. The story takes what is saved and gives the
// table the new values only on `Refresh`, as the web service of a display.

const story = 'table/TimeSeriesTableToCheck/ToCheck'
const hour = 3_600_000
const start = Date.UTC(2025, 2, 1)
const timeOf = (row: number) => start + row * hour

function viewport(component: Locator) {
  return component.locator('.ui-table__viewport')
}

function rowAt(component: Locator, time: number) {
  return component.locator(
    `tbody tr[data-row-id="${new Date(time).toISOString()}"]`,
  )
}

function cellAt(component: Locator, time: number, series: string) {
  return rowAt(component, time).locator(`td[data-column-id="${series}"]`)
}

const valueField = (cell: Locator) =>
  cell.locator('input[aria-label^="Value for"]')
const commentField = (cell: Locator) =>
  cell.locator('input[aria-label^="Comment for"]')

/** The times of the rows that are drawn, from the top */
function rowTimes(component: Locator) {
  return component
    .locator('tbody tr[data-row-id]')
    .evaluateAll((rows) =>
      rows.map((row) => Date.parse((row as HTMLElement).dataset.rowId!)),
    )
}

async function scrollTo(component: Locator, scrollTop: number) {
  const view = viewport(component)
  await view.dispatchEvent('pointerdown')
  await view.evaluate((element, top) => (element.scrollTop = top), scrollTop)
  await expect
    .poll(() => view.evaluate((element) => Math.round(element.scrollTop)))
    .toBe(scrollTop)
}

async function mountEditing(
  mount: (story: string, props?: object) => Promise<Locator>,
  props: object = {},
) {
  const component = await mount(story, props)
  await expect(component.getByTestId('jump-to-t0')).toBeVisible()
  await component.getByRole('button', { name: 'Edit data' }).click()
  await scrollTo(component, 0)
  // The rows at the top are drawn
  await expect(component.locator('tbody tr[data-index="0"]')).toBeVisible()
  await expect(component.locator('tbody tr[data-index="40"]')).toHaveCount(0)
  return component
}

/** What the story got to save, one entry for each save */
async function savedData(page: Page) {
  const text = await page.getByTestId('saved-data').textContent()
  return JSON.parse(text ?? '[]') as Record<
    string,
    { date: string; time: string; value: string; comment?: string }[]
  >[]
}

test.describe('a row that is inserted while editing', () => {
  for (const sort of ['descending', 'ascending'] as const) {
    test(`keeps the order of a table that is sorted ${sort}`, async ({
      mount,
    }) => {
      const component = await mountEditing(mount, { irregular: true, sort })
      const isOrdered = (times: number[]) =>
        times.every(
          (time, index) =>
            index === 0 ||
            (sort === 'descending'
              ? time < times[index - 1]
              : time > times[index - 1]),
        )
      const before = await rowTimes(component)
      expect(isOrdered(before)).toBe(true)

      // The third row from the top, and a row after it
      await rowAt(component, before[2])
        .locator('td[data-column-id="date"]')
        .click()
      await component
        .getByRole('button', { name: 'Insert row after selected row' })
        .click()

      await expect(
        component.locator('input[aria-label="Date for new row"]'),
      ).toHaveCount(1)
      const after = await rowTimes(component)
      expect(isOrdered(after)).toBe(true)
      expect(after.slice(0, 3)).toEqual(before.slice(0, 3))
      // The new row stands below the selected one, between it and the next
      expect(after[4]).toBe(before[3])
      await expect(
        component.locator('thead th[data-column-id="date"]').last(),
      ).toHaveAttribute('aria-sort', sort)
    })
  }
})

test.describe('a row is inserted next to the row the user selected', () => {
  const selected = (row: number) => new Date(timeOf(row)).toISOString()

  for (const { side, inserted } of [
    { side: 'before', inserted: 1.5 },
    { side: 'after', inserted: 2.5 },
  ]) {
    test(`${side} it, also when the selected time moves on`, async ({
      mount,
    }) => {
      const props = { irregular: true, selected: selected(7) }
      const component = await mountEditing(mount, props)
      const userRow = rowAt(component, timeOf(2))
      await userRow.locator('td[data-column-id="date"]').click()

      // As a following time slider does
      await component.update({ ...props, selected: selected(8) })
      await component
        .getByRole('button', { name: `Insert row ${side} selected row` })
        .click()

      await expect(rowAt(component, timeOf(inserted))).toHaveCount(1)
      await expect(userRow).toHaveAttribute('aria-selected', 'true')
    })
  }

  test('also when the selected time is in a gap', async ({ mount }) => {
    // No rows from 05:00 to 18:00
    const props = { irregular: true, gap: true }
    const component = await mountEditing(mount, props)
    await rowAt(component, timeOf(2))
      .locator('td[data-column-id="date"]')
      .click()

    await component.update({ ...props, selected: selected(11) })
    await expect(component.getByTestId('return-to-selected-date')).toBeVisible()
    await component
      .getByRole('button', { name: 'Insert row after selected row' })
      .click()

    await expect(rowAt(component, timeOf(2.5))).toHaveCount(1)
  })
})

test.describe('a new row without a value', () => {
  test('says at the row and near Save that it is not saved', async ({
    mount,
    page,
  }) => {
    const component = await mountEditing(mount, { irregular: true })
    const times = await rowTimes(component)
    await rowAt(component, times[2])
      .locator('td[data-column-id="date"]')
      .click()
    await component
      .getByRole('button', { name: 'Insert row after selected row' })
      .click()
    const row = component.locator(
      'tbody tr:has(input[aria-label="Date for new row"])',
    )
    const cell = row.locator('td[data-column-id="level"]')

    // Nothing typed: nothing to say
    await expect(valueField(cell)).not.toHaveAttribute('aria-invalid', 'true')
    await commentField(cell).fill('Read by hand')
    await expect(valueField(cell)).toHaveAttribute('aria-invalid', 'true')
    await expect(valueField(cell)).toHaveAccessibleDescription(
      'Without a value this is not saved',
    )
    const note = component.getByTestId('rows-without-value')
    await expect(note).toHaveText('1 cell without a value is not saved')

    // Another cell with a change: Save sends that one, the note stays true
    await valueField(cellAt(component, times[0], 'level')).fill('9.5')
    await component
      .locator('thead th[data-column-id="level"]')
      .getByRole('button', { name: 'Save', exact: true })
      .click()
    await expect.poll(() => savedData(page)).toHaveLength(1)
    expect((await savedData(page))[0].level).toHaveLength(1)
  })

  test('is saved once it has a value', async ({ mount, page }) => {
    const component = await mountEditing(mount, { irregular: true })
    const times = await rowTimes(component)
    await rowAt(component, times[2])
      .locator('td[data-column-id="date"]')
      .click()
    await component
      .getByRole('button', { name: 'Insert row after selected row' })
      .click()
    const cell = component
      .locator('tbody tr:has(input[aria-label="Date for new row"])')
      .locator('td[data-column-id="level"]')

    await commentField(cell).fill('Read by hand')
    await valueField(cell).fill('3.21')
    await expect(valueField(cell)).not.toHaveAttribute('aria-invalid', 'true')
    await expect(component.getByTestId('rows-without-value')).toHaveCount(0)
    await component
      .locator('thead th[data-column-id="level"]')
      .getByRole('button', { name: 'Save', exact: true })
      .click()
    await expect.poll(() => savedData(page)).toHaveLength(1)
    expect((await savedData(page))[0].level).toEqual([
      expect.objectContaining({ value: '3.21', comment: 'Read by hand' }),
    ])
  })
})

test.describe('a series that is saved while another one is edited', () => {
  test('shows what was saved, and saves the old value when it is typed back', async ({
    mount,
    page,
  }) => {
    const component = await mountEditing(mount)
    const level = cellAt(component, timeOf(2), 'level')
    const old = await valueField(level).inputValue()
    const saveLevel = component
      .locator('thead th[data-column-id="level"]')
      .getByRole('button', { name: 'Save', exact: true })

    await valueField(level).fill('9.5')
    await saveLevel.click()
    await expect.poll(() => savedData(page)).toHaveLength(1)
    // Rain is still edited; the table has no new data from the service yet
    await expect(valueField(cellAt(component, timeOf(2), 'rain'))).toBeVisible()
    await expect(level).toHaveText(/^9\.50?$/)

    // The old value again is a change now
    await component
      .locator('thead th[data-column-id="level"]')
      .getByRole('button', { name: /^Edit / })
      .click()
    await expect(valueField(level)).toHaveValue('9.5')
    await valueField(level).fill(old)
    await expect(component.getByTestId('unsaved-count')).toHaveText(
      '1 not saved',
    )
    await saveLevel.click()
    await expect.poll(() => savedData(page)).toHaveLength(2)
    expect((await savedData(page))[1].level).toEqual([
      expect.objectContaining({ value: old }),
    ])
    await expect(level).toHaveText(old)
  })

  test('has what the service gives after a refresh', async ({
    mount,
    page,
  }) => {
    const component = await mountEditing(mount)
    const level = cellAt(component, timeOf(2), 'level')

    await valueField(level).fill('9.5')
    await component
      .locator('thead th[data-column-id="level"]')
      .getByRole('button', { name: 'Save', exact: true })
      .click()
    await expect(level).toHaveText(/^9\.50?$/)
    await page.getByTestId('refresh').click()
    await expect(level).toHaveText(/^9\.50?$/)
    await expect(valueField(cellAt(component, timeOf(2), 'rain'))).toBeVisible()
  })
})

/** Selects the row of a time and inserts a row after it, as shown */
async function insertAfter(component: Locator, time: number) {
  await rowAt(component, time).locator('td[data-column-id="date"]').click()
  await component
    .getByRole('button', { name: 'Insert row after selected row' })
    .click()
}

/** Gives a new row another time, in the time zone of the story: UTC */
async function setNewRowDate(component: Locator, from: number, to: number) {
  const date = rowAt(component, from).locator(
    'input[aria-label="Date for new row"]',
  )
  await date.fill(new Date(to).toISOString().slice(0, 16))
  await date.blur()
  await expect(rowAt(component, to)).toHaveCount(1)
}

/** The row and the column of the cell that holds the focus */
function focusedCell(page: Page) {
  return page.evaluate(() => {
    const active = document.activeElement
    return {
      row: active?.closest<HTMLElement>('tr[data-row-id]')?.dataset.rowId,
      column:
        active?.closest<HTMLElement>('td[data-column-id]')?.dataset.columnId,
    }
  })
}

test.describe('a new row that gets another date', () => {
  for (const sort of ['ascending', 'descending'] as const) {
    test(`keeps the rows in the order of their dates, sorted ${sort}`, async ({
      mount,
      page,
    }) => {
      const component = await mountEditing(mount, { irregular: true, sort })
      // The story is four days of hours; the rows of the first day are at
      // the top, or at the end when the latest row is on top
      if (sort === 'descending') await scrollTo(component, 83 * 32)
      await expect(rowAt(component, timeOf(5))).toBeVisible()
      // Shown after 05:00: half an hour later, or earlier
      const inserted = timeOf(5) + (sort === 'ascending' ? 0.5 : -0.5) * hour
      const moved = timeOf(9) + 0.5 * hour

      await insertAfter(component, timeOf(5))
      await valueField(cellAt(component, inserted, 'level')).fill('5')
      await setNewRowDate(component, inserted, moved)
      await valueField(cellAt(component, timeOf(7), 'rain')).fill('1.5')

      const times = await rowTimes(component)
      expect(
        times.every(
          (time, index) =>
            index === 0 ||
            (sort === 'ascending'
              ? time > times[index - 1]
              : time < times[index - 1]),
        ),
      ).toBe(true)

      // Only what is not saved: the two changes
      await component.getByTestId('to-check-count').click()
      for (const kind of ['gap', 'unreliable', 'doubtful']) {
        await page.getByTestId(`to-check-kind-${kind}`).click()
      }
      await page.keyboard.press('Escape')
      const stop = component.getByTestId('to-check-stop')
      const places = [
        {
          time: timeOf(7),
          column: 'rain',
          text: /Not saved, Rain East.*07:00/,
        },
        { time: moved, column: 'level', text: /Not saved, Level North.*09:30/ },
      ]
      // From the top of the table, as it shows them
      if (sort === 'descending') places.reverse()
      for (const place of places) {
        await component.getByTestId('to-check-next').click()
        await expect(stop).toHaveText(place.text)
        await expect
          .poll(() => focusedCell(page))
          .toEqual({
            row: new Date(place.time).toISOString(),
            column: place.column,
          })
      }

      // A second row after 05:00 is half an hour from it again
      await insertAfter(component, timeOf(5))
      await expect(rowAt(component, inserted)).toHaveCount(1)
      await expect(
        rowAt(component, inserted).locator(
          'input[aria-label="Date for new row"]',
        ),
      ).toHaveCount(1)
    })
  }
})

test.describe('a new row that is saved while another series is edited', () => {
  /** A new row after 05:00 with a value for Level, which is saved */
  async function saveNewRow(component: Locator, page: Page) {
    const inserted = timeOf(5) + 0.5 * hour
    await insertAfter(component, timeOf(5))
    await valueField(cellAt(component, inserted, 'level')).fill('5')
    await component
      .locator('thead th[data-column-id="level"]')
      .getByRole('button', { name: 'Save', exact: true })
      .click()
    await expect.poll(() => savedData(page)).toHaveLength(1)
    // Rain is still edited
    await expect(valueField(cellAt(component, timeOf(2), 'rain'))).toBeVisible()
    return inserted
  }
  const rainHeader = (component: Locator) =>
    component.locator('thead th[data-column-id="rain"]')

  test('stays when the service gives it and the other edit is cancelled', async ({
    mount,
    page,
  }) => {
    const component = await mountEditing(mount, { irregular: true })
    const inserted = await saveNewRow(component, page)

    await page.getByTestId('refresh').click()
    await expect(cellAt(component, inserted, 'level')).toHaveText(/^5(\.0+)?$/)
    await rainHeader(component)
      .getByRole('button', { name: 'Cancel', exact: true })
      .click()

    await expect(valueField(cellAt(component, timeOf(2), 'rain'))).toHaveCount(
      0,
    )
    await expect(rowAt(component, inserted)).toHaveCount(1)
    await expect(cellAt(component, inserted, 'level')).toHaveText(/^5(\.0+)?$/)
  })

  test('stays when the other edit is cancelled before a refresh', async ({
    mount,
    page,
  }) => {
    const component = await mountEditing(mount, { irregular: true })
    const inserted = await saveNewRow(component, page)

    await rainHeader(component)
      .getByRole('button', { name: 'Cancel', exact: true })
      .click()

    await expect(rowAt(component, inserted)).toHaveCount(1)
    await expect(cellAt(component, inserted, 'level')).toHaveText(/^5(\.0+)?$/)
  })

  test('has a fixed time, and emptying its value is a change to save', async ({
    mount,
    page,
  }) => {
    const component = await mountEditing(mount, { irregular: true })
    const inserted = await saveNewRow(component, page)

    // Its time is with the service: no field for it any more
    await expect(
      component.locator('input[aria-label="Date for new row"]'),
    ).toHaveCount(0)

    await component
      .locator('thead th[data-column-id="level"]')
      .getByRole('button', { name: /^Edit / })
      .click()
    const value = valueField(cellAt(component, inserted, 'level'))
    await expect(value).toHaveValue('5')
    await value.fill('')
    await expect(component.getByTestId('unsaved-count')).toHaveText(
      '1 not saved',
    )
    await expect(
      component
        .locator('thead th[data-column-id="level"]')
        .getByRole('button', { name: 'Save', exact: true }),
    ).toBeEnabled()
  })
})

test.describe('a new row that is still empty', () => {
  test('is nothing to check', async ({ mount }) => {
    const component = await mountEditing(mount, { irregular: true })
    const count = component
      .getByTestId('to-check-count')
      .locator('span:visible')
    const before = await count.textContent()

    await insertAfter(component, timeOf(5))

    await expect(
      component.locator('input[aria-label="Date for new row"]'),
    ).toHaveCount(1)
    await expect(count).toHaveText(before ?? '')
    await expect(
      rowAt(component, timeOf(5) + 0.5 * hour).locator('.table-cell__gap'),
    ).toHaveCount(0)
  })
})

test.describe('a comment that is changed after another save', () => {
  // Level is saved as 111 while Rain is still edited; then only the comment
  // of Level changes. The change of Rain is in another row, or in the row of
  // Level itself: there the edit of the comment starts from what the table
  // has for the cell, which must be what was saved.
  for (const { where, rainRow } of [
    { where: 'another row', rainRow: 3 },
    { where: 'the same row', rainRow: 1 },
  ]) {
    test(`is saved with the value that was saved before, with a change of the other series in ${where}`, async ({
      mount,
      page,
    }) => {
      const component = await mountEditing(mount)
      const level = cellAt(component, timeOf(1), 'level')
      const levelHeader = component.locator('thead th[data-column-id="level"]')
      const saveLevel = levelHeader.getByRole('button', {
        name: 'Save',
        exact: true,
      })

      await valueField(level).fill('111')
      await valueField(cellAt(component, timeOf(rainRow), 'rain')).fill('2.5')
      await saveLevel.click()
      await expect.poll(() => savedData(page)).toHaveLength(1)
      expect((await savedData(page))[0].level).toEqual([
        expect.objectContaining({ value: '111' }),
      ])

      // Level again, and only its comment
      await levelHeader.getByRole('button', { name: /^Edit / }).click()
      await commentField(level).fill('Read by hand')
      await saveLevel.click()
      await expect.poll(() => savedData(page)).toHaveLength(2)
      expect((await savedData(page))[1].level).toEqual([
        expect.objectContaining({ value: '111', comment: 'Read by hand' }),
      ])
    })
  }
})

test.describe('a series that is being saved', () => {
  test('has fields that can be read and not changed, and keep the focus', async ({
    mount,
    page,
  }) => {
    const component = await mountEditing(mount, { saveDelay: 1500 })
    const level = cellAt(component, timeOf(1), 'level')
    const value = valueField(level)
    const flag = level.locator('select')

    await value.fill('9.5')
    await component
      .locator('thead th[data-column-id="level"]')
      .getByRole('button', { name: 'Save', exact: true })
      .click()

    // While the save runs
    await expect(value).toHaveAttribute('readonly', '')
    await expect(commentField(level)).toHaveAttribute('readonly', '')
    await expect(flag).toHaveAttribute('aria-disabled', 'true')
    await value.focus()
    await page.keyboard.type('77')
    await expect(value).toHaveValue('9.5')
    await expect(value).toBeFocused()
    const chosen = await flag.inputValue()
    await flag.focus()
    await page.keyboard.press('ArrowDown')
    await expect(flag).toHaveValue(chosen)
    await expect(flag).toBeFocused()
    // The other series is not saved: it can be changed
    await expect(
      valueField(cellAt(component, timeOf(1), 'rain')),
    ).not.toHaveAttribute('readonly', '')

    await expect.poll(() => savedData(page)).toHaveLength(1)
    expect((await savedData(page))[0].level).toEqual([
      expect.objectContaining({ value: '9.5' }),
    ])
    await expect(level).toHaveText(/^9\.50?$/)
  })
})

test.describe('a new row of which a series is being saved', () => {
  test('keeps its time until the save ends', async ({ mount, page }) => {
    const component = await mountEditing(mount, {
      irregular: true,
      saveDelay: 1500,
    })
    const inserted = timeOf(2) + 0.5 * hour
    await insertAfter(component, timeOf(2))
    await valueField(cellAt(component, inserted, 'level')).fill('5.5')
    const date = rowAt(component, inserted).locator(
      'input[aria-label="Date for new row"]',
    )
    await expect(date).not.toHaveAttribute('readonly', '')
    await component
      .locator('thead th[data-column-id="level"]')
      .getByRole('button', { name: 'Save', exact: true })
      .click()

    // While the save runs: the date can be read, has the focus, and stays
    await expect(date).toHaveAttribute('readonly', '')
    await date.focus()
    await page.keyboard.type('06')
    await expect(date).toBeFocused()
    // Also for what gets past a field that is read-only
    await date.evaluate((input: HTMLInputElement) => {
      input.value = '2025-03-01T06:30'
    })
    await date.blur()

    await expect.poll(() => savedData(page)).toHaveLength(1)
    expect((await savedData(page))[0].level).toEqual([
      expect.objectContaining({ time: '02:30:00', value: '5.5' }),
    ])
    await expect(cellAt(component, inserted, 'level')).toHaveText(/^5\.50?$/)
    await expect(rowAt(component, timeOf(6) + 0.5 * hour)).toHaveCount(0)
  })
})

test.describe('a new row with a value for one series only', () => {
  test('is no gap in the other series after Save all', async ({
    mount,
    page,
  }) => {
    const component = await mountEditing(mount, {
      irregular: true,
      clean: true,
    })
    const inserted = timeOf(2) + 0.5 * hour
    await insertAfter(component, timeOf(2))
    await valueField(cellAt(component, inserted, 'level')).fill('5.5')
    await component.getByRole('button', { name: 'Save all changes' }).click()
    await expect.poll(() => savedData(page)).toHaveLength(1)

    await expect(cellAt(component, inserted, 'level')).toHaveText(/^5\.50?$/)
    // Nothing was typed or sent for Rain at that time
    await expect(
      cellAt(component, inserted, 'rain').locator('.table-cell__gap'),
    ).toHaveCount(0)
    await expect(component.getByTestId('table-to-check')).toHaveCount(0)
  })

  test('still says that a comment for the other series needs a value', async ({
    mount,
    page,
  }) => {
    const component = await mountEditing(mount, { irregular: true })
    const inserted = timeOf(2) + 0.5 * hour
    await insertAfter(component, timeOf(2))
    const rain = cellAt(component, inserted, 'rain')
    const rainHeader = component.locator('thead th[data-column-id="rain"]')
    await valueField(cellAt(component, inserted, 'level')).fill('5.5')
    await commentField(rain).fill('Read by hand')
    await expect(rainHeader.getByTestId('rows-without-value')).toHaveText(
      '1 cell without a value is not saved',
    )

    await component
      .locator('thead th[data-column-id="level"]')
      .getByRole('button', { name: 'Save', exact: true })
      .click()
    await expect.poll(() => savedData(page)).toHaveLength(1)

    // Level is saved; for Rain nothing changed
    await expect(commentField(rain)).toHaveValue('Read by hand')
    await expect(valueField(rain)).toHaveAttribute('aria-invalid', 'true')
    await expect(rainHeader.getByTestId('rows-without-value')).toHaveText(
      '1 cell without a value is not saved',
    )
    await expect(rainHeader.getByTestId('unsaved-count')).toHaveCount(0)
    await expect(
      rainHeader.getByRole('button', { name: 'Save', exact: true }),
    ).toBeDisabled()
  })
})
