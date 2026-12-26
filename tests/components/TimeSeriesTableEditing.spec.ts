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
      'Without a value this row is not saved',
    )
    const note = component.getByTestId('rows-without-value')
    await expect(note).toHaveText('1 row without a value is not saved')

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
