import { test, expect, type Locator } from '@playwright/test'

// Reading the time series table: values, flags and cells without a value

const stories = 'table/TimeSeriesTableReading'

function cell(component: Locator, row: number, series = 'level') {
  return component
    .locator('tbody tr[data-row-id]')
    .nth(row)
    .locator(`td[data-column-id="${series}"]`)
}

test.describe('cells of the time series table', () => {
  test('a time without a value between two values is a muted box without a flag mark', async ({
    mount,
    page,
  }) => {
    const component = await mount(`${stories}/QualityFlags`)

    const reliable = cell(component, 0)
    await expect(reliable.locator('.value')).toHaveText('6.42')
    await expect(reliable.locator('.table-cell__mark')).toHaveCount(0)

    const empty = cell(component, 3)
    const gap = empty.getByRole('img', { name: 'No value' })
    await expect(gap).toBeVisible()
    // The box is a drawing with a size, the cell has no text
    const box = (await gap.boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(20)
    expect(box.height).toBeGreaterThanOrEqual(10)
    await expect(empty).toHaveText('')
    await expect(empty.locator('.table-cell__mark')).toHaveCount(0)
    await expect(empty.locator('.table-cell__run')).toHaveCount(0)
    const colours = await empty.evaluate((element) => ({
      gap: getComputedStyle(element.querySelector('.table-cell__gap')!).stroke,
      text: getComputedStyle(element).color,
    }))
    expect(colours.gap).not.toBe(colours.text)

    // The tooltip tells what is missing, from when to when, and the flag
    await empty.hover()
    const tooltip = page.getByRole('tooltip')
    await expect(tooltip).toContainText('No value')
    await expect(tooltip).toContainText(
      /from 1 Mar 2025, \d\d:30 to 1 Mar 2025, \d\d:50, 3 times/,
    )
    await expect(tooltip).toContainText('Missing')
  })

  test('a value with a flag has the flag colour and a shape per quality', async ({
    mount,
  }) => {
    const component = await mount(`${stories}/QualityFlags`)

    const doubtful = cell(component, 1).locator('.table-cell__mark')
    await expect(doubtful).toHaveAttribute('data-shape', 'triangle')
    await expect(doubtful).toHaveCSS('fill', 'rgb(255, 200, 0)')
    await expect(cell(component, 1).getByRole('img')).toHaveAccessibleName(
      'Doubtful',
    )
    await expect(cell(component, 1)).toHaveText('6.51')

    const unreliable = cell(component, 2).locator('.table-cell__mark')
    await expect(unreliable).toHaveAttribute('data-shape', 'diamond')
    await expect(unreliable).toHaveCSS('fill', 'rgb(255, 255, 0)')
    await expect(cell(component, 2).getByRole('img')).toHaveAccessibleName(
      'Unreliable',
    )
    await expect(cell(component, 2)).toHaveText('9.87')

    await expect(
      cell(component, 6).locator('.table-cell__mark'),
    ).toHaveAttribute('data-shape', 'circle')
  })

  /** The names of what a cell draws, as a screen reader gets them */
  const names = (locator: Locator) =>
    locator.evaluate((element) =>
      [...element.querySelectorAll('[aria-label]')].map((part) =>
        part.getAttribute('aria-label'),
      ),
    )

  test('a time without a value is only the box, whatever its flag', async ({
    mount,
    page,
  }) => {
    const component = await mount(`${stories}/QualityFlags`)

    // Original, completed and corrected unreliable, none with a user
    for (const index of [3, 8, 9]) {
      await expect(
        cell(component, index).locator('.table-cell__gap'),
      ).toHaveCount(1)
      await expect(
        cell(component, index).locator('svg:not(.table-cell__gap), i'),
      ).toHaveCount(0)
      expect(await names(cell(component, index))).toEqual(['No value'])
    }

    // The flag is still in the tooltip of the cell
    await cell(component, 8).hover()
    await expect(page.getByRole('tooltip')).toContainText(
      'Completed unreliable',
    )
  })

  test('a cell a user emptied has a pencil, one with a comment its corner', async ({
    mount,
  }) => {
    const component = await mount(`${stories}/QualityFlags`)

    const edited = cell(component, 4)
    await expect(edited.getByRole('img', { name: 'Edited' })).toBeVisible()
    expect(await names(edited)).toEqual(['Edited', 'No value'])

    const commented = cell(component, 5)
    await expect(commented.locator('.table-cell__gap')).toBeVisible()
    await expect(commented.locator('.table-cell__comment')).toBeVisible()
    expect(await names(commented)).toEqual(['Has a comment', 'No value'])

    expect(await names(cell(component, 10))).toEqual([
      'Has a comment',
      'Edited',
      'No value',
    ])
    // None of them has a quality mark
    for (const index of [4, 5, 10]) {
      await expect(
        cell(component, index).locator('.table-cell__mark'),
      ).toHaveCount(0)
    }
  })

  test('a value keeps its mark with the flags an empty cell loses it for', async ({
    mount,
  }) => {
    const component = await mount(`${stories}/QualityFlags`)

    // Two unreliable values after each other: one shape, a line on both
    await expect(
      cell(component, 11).locator('.table-cell__mark'),
    ).toHaveAttribute('data-shape', 'diamond')
    await expect(cell(component, 12).locator('.table-cell__mark')).toHaveCount(
      0,
    )
    for (const index of [11, 12]) {
      await expect(
        cell(component, index).locator('.table-cell__run'),
      ).toHaveCount(1)
    }
    expect(await names(cell(component, 11))).toEqual(['Unreliable'])
    // The second one was changed by a user: a value has the pencil too
    expect(await names(cell(component, 12))).toEqual(['Unreliable', 'Edited'])
  })
})

/** Selects the rows of the table that are drawn and copies them */
async function copyRows(component: Locator) {
  const page = component.page()
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await component.locator('tbody').evaluate((body) => {
    const range = document.createRange()
    range.selectNodeContents(body)
    const selection = getSelection()!
    selection.removeAllRanges()
    selection.addRange(range)
  })
  await page.keyboard.press('ControlOrMeta+c')
  const text = await page.evaluate(() => navigator.clipboard.readText())
  return text
    .replace(/\r/g, '')
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => line.split('\t').map((cell) => cell.trim()))
}

function dates(component: Locator) {
  return component
    .locator('tbody tr[data-row-id] .table-date-value')
    .allTextContents()
}

test.describe('copying cells of the time series table', () => {
  test('gives the dates and the values as they are, nothing for a missing value', async ({
    mount,
  }) => {
    const component = await mount(`${stories}/QualityFlags`)
    await expect(cell(component, 7)).toBeVisible()
    // What the cells show: zeros for the decimals of the column, a dash
    await expect(cell(component, 6).locator('.value')).toHaveAttribute(
      'data-padding',
      '0',
    )

    const values = [
      ...['6.42', '6.51', '9.87', '', '', '', '0.2', '6.4'],
      ...['', '', '', '5.1', '5.2'],
    ]
    const expected = (await dates(component)).map((date, row) => [
      date,
      values[row],
    ])
    expect(expected).toHaveLength(13)
    expect(await copyRows(component)).toEqual(expected)
  })

  test('gives the date alone for the rows at the lines of T0 and Now', async ({
    mount,
  }) => {
    const component = await mount(`${stories}/Forecast`, {
      t0s: ['2025-03-05T13:00:00.000Z'],
      height: '300px',
    })
    await expect(
      component.getByTestId('table-time-line-label-now'),
    ).toBeVisible()
    await expect(
      component.getByTestId('table-time-line-label-t0'),
    ).toBeVisible()

    const copied = await copyRows(component)
    expect(copied.map((row) => row[0])).toEqual(await dates(component))
    for (const row of copied) {
      expect(row).toHaveLength(13)
      for (const value of row.slice(1))
        expect(value).toMatch(/^(\d+(\.\d+)?)?$/)
    }
  })
})
