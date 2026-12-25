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
  test('a cell without a value is a muted dash without a flag mark', async ({
    mount,
    page,
  }) => {
    const component = await mount(`${stories}/QualityFlags`)

    const reliable = cell(component, 0)
    await expect(reliable.locator('.value')).toHaveText('6.42')
    await expect(reliable.locator('svg')).toHaveCount(0)

    const empty = cell(component, 3)
    await expect(empty.locator('.table-cell__dash')).toHaveText('–')
    await expect(empty.locator('svg')).toHaveCount(0)
    await expect(empty).toContainText('No value')
    const colours = await empty.evaluate((element) => ({
      dash: getComputedStyle(element.querySelector('.table-cell__dash')!).color,
      text: getComputedStyle(element).color,
    }))
    expect(colours.dash).not.toBe(colours.text)

    // The flag stays in the tooltip of the cell
    await empty.hover()
    await expect(page.getByRole('tooltip')).toContainText('Missing')
  })

  test('a value with a flag has the flag colour and a shape per quality', async ({
    mount,
  }) => {
    const component = await mount(`${stories}/QualityFlags`)

    const doubtful = cell(component, 1).locator('svg')
    await expect(doubtful).toHaveAttribute('data-shape', 'triangle')
    await expect(doubtful).toHaveCSS('fill', 'rgb(255, 200, 0)')
    await expect(cell(component, 1)).toContainText('Doubtful: 6.51')

    const unreliable = cell(component, 2).locator('svg')
    await expect(unreliable).toHaveAttribute('data-shape', 'diamond')
    await expect(unreliable).toHaveCSS('fill', 'rgb(255, 255, 0)')
    await expect(cell(component, 2)).toContainText('Unreliable: 9.87')

    await expect(cell(component, 6).locator('svg')).toHaveAttribute(
      'data-shape',
      'circle',
    )
  })

  test('a missing value that was edited or has a comment keeps a mark', async ({
    mount,
  }) => {
    const component = await mount(`${stories}/QualityFlags`)

    const edited = cell(component, 4)
    await expect(edited.locator('svg')).toHaveAttribute('data-shape', 'diamond')
    await expect(edited.getByRole('img', { name: 'Edited' })).toBeVisible()

    const commented = cell(component, 5)
    await expect(commented.locator('.table-cell__dash')).toBeVisible()
    await expect(
      commented.getByRole('img', { name: 'Has a comment' }),
    ).toBeVisible()
  })
})
