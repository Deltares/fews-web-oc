import { test, expect, type Locator } from '@playwright/test'
import { expectNoViolations } from './axe'

// The columns of the time series table: groups of series that share the
// start of their name, and values with the decimals of their column

const forecast = 'table/TimeSeriesTableReading/Forecast'
const columns = 'table/TimeSeriesTableColumns/Columns'

function header(component: Locator, id: string) {
  // With groups the first header row has an empty cell for a single column
  return component.locator(`thead th[data-column-id="${id}"]`).last()
}

/** The name a header shows; its cell also holds the text of its tooltip */
function name(component: Locator, id: string) {
  return header(component, id).locator(
    '.table-header-name, .table-column-header__name',
  )
}

function values(component: Locator, id: string) {
  return component
    .locator(`tbody tr[data-row-id] td[data-column-id="${id}"]`)
    .evaluateAll((cells) =>
      cells.map((cell) => cell.querySelector('.value')?.textContent?.trim()),
    )
}

function width(locator: Locator) {
  return locator.evaluate((element) => element.getBoundingClientRect().width)
}

test.describe('columns of the time series table', () => {
  test('series that share the start of their name and their unit are a group', async ({
    mount,
  }) => {
    const component = await mount(forecast)

    await expect(
      component.locator('thead tr').first().locator('.table-header-name'),
    ).toHaveText(['Turbidity Main Channel[NTU]', 'Oxygen Main Channel[mg/l]'])
    await expect(header(component, 'group-0')).toHaveAttribute('colspan', '6')

    // A column has what tells it apart; forecast and hindcast stay visible
    const names = component
      .locator('thead tr')
      .last()
      .locator('.table-header-name')
    await expect(names).toHaveText([
      'Alpha Forecast',
      'Beta Forecast',
      'Gamma Forecast',
      'Alpha Hindcast',
      'Beta Hindcast',
      'Gamma Hindcast',
      'Alpha Forecast',
      'Beta Forecast',
      'Gamma Forecast',
      'Alpha Hindcast',
      'Beta Hindcast',
      'Gamma Hindcast',
    ])
    // The coloured line of each series stays under its header
    await expect(component.locator('.ui-table__column-accent')).toHaveCount(12)

    await expectNoViolations(component.page())
  })

  test('the full name of a column is its tooltip, by mouse and by keyboard', async ({
    mount,
    page,
  }) => {
    const component = await mount(forecast)
    const name = header(component, 'ntu-alpha-forecast').getByRole('button')
    await expect(name).toHaveText('Alpha Forecast')

    await name.hover()
    await expect(page.getByRole('tooltip')).toHaveText(
      'Turbidity Main Channel Alpha [1] Forecast [NTU]',
    )
    await page.mouse.move(0, 0)

    // The names of the header are one tab stop
    const stops = component.locator('[data-table-header-name][tabindex="0"]')
    await expect(stops).toHaveCount(1)
    await stops.focus()
    await expect(stops).toHaveText('Turbidity Main Channel[NTU]')
    await page.keyboard.press('ArrowRight')
    await expect(header(component, 'group-1').getByRole('button')).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(name).toBeFocused()
    await expect(name).toHaveAttribute('tabindex', '0')
    await expect(stops).toHaveCount(1)
    await expect(page.getByRole('tooltip')).toHaveText(
      'Turbidity Main Channel Alpha [1] Forecast [NTU]',
    )
    await page.keyboard.press('End')
    await expect(
      header(component, 'mg/l-gamma-hindcast').getByRole('button'),
    ).toBeFocused()
  })

  test('a series without a shared name has its full name and unit, without a group', async ({
    mount,
  }) => {
    const component = await mount(columns)

    await expect(name(component, 'group-0')).toHaveText(
      'Discharge River North[m3/s]',
    )
    await expect(name(component, 'upstream')).toHaveText('Upstream')
    await expect(name(component, 'downstream')).toHaveText('Downstream')
    // Another unit never shares a group
    await expect(name(component, 'level')).toHaveText(
      'Discharge River North Level [m]',
    )
    await expect(header(component, 'level').getByRole('button')).toHaveCount(0)
    // Without a unit, and without a name
    await expect(name(component, 'rain')).toHaveText('Rainfall')
    await expect(name(component, 'nameless')).toHaveText('nameless')

    await expectNoViolations(component.page())
  })

  test('a long group name is cut off, its unit and its columns are not', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 700, height: 500 })
    const component = await mount(columns, { width: '680px' })
    const group = header(component, 'group-4')
    await component
      .locator('.ui-table__viewport')
      .evaluate((element) => (element.scrollLeft = element.scrollWidth))

    const cut = await group
      .locator('.table-header-name__text')
      .evaluate((element) => element.scrollWidth > element.clientWidth)
    expect(cut).toBe(true)
    await expect(group.locator('.table-header-name__suffix')).toBeVisible()
    await expect(group.locator('.table-header-name__suffix')).toHaveText('[°C]')
    await expect(name(component, 'lower')).toHaveText('lower sensor')
    await expect(name(component, 'upper')).toHaveText('upper sensor')
    // The group is as wide as its two columns
    const columnWidths =
      (await width(header(component, 'lower'))) +
      (await width(header(component, 'upper')))
    expect(Math.abs((await width(group)) - columnWidths)).toBeLessThan(1)

    // The full name is the name of the button and its tooltip
    const button = group.getByRole('button', {
      name: /behind the old lock \[°C\]$/,
    })
    await button.hover()
    await expect(
      page.locator('[data-slot="tooltip-content"]').filter({ visible: true }),
    ).toContainText('behind the old lock')
  })

  test('the values of a column have the same number of decimals', async ({
    mount,
    page,
  }) => {
    const component = await mount(columns)

    expect(await values(component, 'upstream')).toEqual([
      '12.000',
      '12.500',
      '12.250',
      '1234.125',
      '–',
      '-0.500',
    ])
    // Noise of a calculation and exponent notation are shown as they are
    expect(await values(component, 'downstream')).toEqual([
      '3.0',
      '0.30000000000000004',
      '1e-7',
      '2.5',
      '1.5e+21',
      '–',
    ])
    expect(await values(component, 'rain')).toEqual([
      '0',
      '0',
      '2',
      '4',
      '0',
      '1',
    ])
    const cell = component
      .locator('tbody tr[data-row-id] td[data-column-id="upstream"]')
      .first()
    await expect(cell).toHaveCSS('font-variant-numeric', 'tabular-nums')

    // The tooltip has the value as it was received
    await cell.hover()
    await expect(page.getByRole('tooltip')).toContainText('12 m3/s')
    await expect(page.getByRole('tooltip')).not.toContainText('12.000')
  })

  test('a column keeps its decimals and its width when other data has fewer', async ({
    mount,
  }) => {
    const component = await mount(columns)
    const column = header(component, 'upstream')
    const before = await width(column)

    await component.getByTestId('whole-numbers').click()

    await expect
      .poll(() => values(component, 'upstream'))
      .toEqual(['7.000', '7.000', '7.000', '7.000', '–', '7.000'])
    expect(await width(column)).toBe(before)
  })

  test('the labels of the lines cover no value', async ({ mount }) => {
    const component = await mount(forecast, { width: '520px' })
    const label = component.getByTestId('table-time-line-label-now')
    await expect(label).toBeVisible()

    const overlap = await component.evaluate((root) => {
      const label = root
        .querySelector('[data-testid="table-time-line-label-now"]')!
        .getBoundingClientRect()
      const cells = root.querySelectorAll(
        'tbody td[data-column-id="ntu-alpha-forecast"] .value',
      )
      return [...cells].some((cell) => {
        const value = cell.getBoundingClientRect()
        return value.left < label.right && value.right > label.left
      })
    })
    expect(overlap).toBe(false)
  })

  test('many series scroll under their group next to the date', async ({
    mount,
  }) => {
    const component = await mount(columns, { kind: 'many', width: '800px' })

    await expect(header(component, 'group-0')).toHaveAttribute('colspan', '40')
    await expect(name(component, 'station-1')).toHaveText('01')
    const date = component.locator('tbody td[data-column-id="date"]').first()
    const left = (await date.boundingBox())!.x

    await component
      .locator('.ui-table__viewport')
      .evaluate((element) => (element.scrollLeft = element.scrollWidth))
    await expect(header(component, 'station-40')).toBeInViewport()
    expect((await date.boundingBox())!.x).toBe(left)
  })

  test('a table without data shows its columns', async ({ mount }) => {
    const component = await mount(columns, { kind: 'empty' })

    await expect(name(component, 'group-0')).toHaveText('Level Station[m]')
    await expect(name(component, 'a')).toHaveText('North')
    await expect(name(component, 'b')).toHaveText('South')
    await expect(component.locator('tbody tr[data-row-id]')).toHaveCount(0)
  })
})
