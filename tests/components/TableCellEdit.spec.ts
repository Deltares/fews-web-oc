import { test, expect, type Locator } from '@playwright/test'
import { leaveDate, typeDate } from './dateField'

/**
 * A key as ui-sdk's formatShortcut shows it: wrapped in a left-to-right
 * isolate, so a right-to-left layout does not reorder it.
 */
function isolated(key: string) {
  return `\u2066${key}\u2069`
}

async function getSaveModifier(component: Locator) {
  return isolated(
    await component.evaluate(() =>
      /Mac|iPod|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl',
    ),
  )
}

// The names of the editors hold the date in the browser's time zone
test.use({ timezoneId: 'UTC' })

test.describe('TableCellEdit', () => {
  test('renders the current value, flag, and comment', async ({ mount }) => {
    const component = await mount('table/TableCellEdit/Default')

    await expect(
      component.getByLabel('Value for series-1 at 1 Jan 2025, 00:00:00'),
    ).toHaveValue('12')
    await expect(
      component.getByLabel('Flag quality for series-1 at 1 Jan 2025, 00:00:00'),
    ).toHaveValue('Reliable')
    await expect(
      component.getByLabel('Comment for series-1 at 1 Jan 2025, 00:00:00'),
    ).toHaveValue('Initial comment')
    await expect(component.getByPlaceholder('value')).toHaveValue('12')
    await expect(component.locator('select')).toHaveValue('Reliable')
    await expect(component.getByPlaceholder('comment')).toHaveValue(
      'Initial comment',
    )
    await expect(component.locator('select option')).toHaveText([
      'Reliable',
      'Doubtful',
      'Unreliable',
      'Persistent Unreliable',
      'Accumulation Reset',
    ])
  })

  test('emits the edited cell data when a field changes', async ({ mount }) => {
    const component = await mount('table/TableCellEdit/Default')

    await component.getByPlaceholder('value').fill('18.5')
    await expect(component.getByTestId('updated-value')).toContainText(
      '"y":18.5',
    )

    await component.getByPlaceholder('comment').fill('Updated comment')
    await expect(component.getByTestId('updated-value')).toContainText(
      '"comment":"Updated comment"',
    )

    await component.locator('select').selectOption('Doubtful')
    await expect(component.getByTestId('updated-value')).toContainText(
      '"flagEdit":"Doubtful"',
    )
  })

  test('shows one visible focus border on native fields', async ({ mount }) => {
    const component = await mount('table/TableCellEdit/Default')
    const valueInput = component.getByLabel(
      'Value for series-1 at 1 Jan 2025, 00:00:00',
    )
    const flagSelect = component.getByLabel(
      'Flag quality for series-1 at 1 Jan 2025, 00:00:00',
    )

    const unfocusedBorder = await valueInput.evaluate(
      (element) => getComputedStyle(element).borderTopColor,
    )
    await valueInput.focus()
    await expect(valueInput).toHaveCSS('outline-style', 'none')
    await expect(valueInput).toHaveCSS('border-top-width', '1px')
    await expect(valueInput).not.toHaveCSS('border-top-color', unfocusedBorder)
    await expect(valueInput).toHaveCSS('height', '26px')
    await expect(valueInput).toHaveCSS('border-radius', '4px')

    await flagSelect.focus()
    await expect(flagSelect).toHaveCSS('outline-style', 'none')
    await expect(flagSelect).toHaveCSS('border-top-width', '1px')
    await expect(flagSelect).not.toHaveCSS('border-top-color', unfocusedBorder)
    await expect(flagSelect).toHaveCSS('height', '26px')
  })
})

test.describe('TableCellEdit in TimeSeriesTable', () => {
  test('uses shared density sizing and controlled checkbox selection', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    await component
      .getByRole('button', { name: 'Edit data', exact: true })
      .click()
    const panel = component.locator('.ui-table-panel')
    const value = component.getByPlaceholder('value').first()
    for (const [density, height] of [
      ['compact', 32],
      ['comfortable', 40],
      ['touch', 44],
    ] as const) {
      await panel.evaluate((element, density) => {
        element.setAttribute('data-density', density)
      }, density)
      await expect(value).toHaveCSS('height', `${height - 6}px`)
      await expect(
        component.locator('tbody tr[data-row-id]').first(),
      ).toHaveCSS('height', `${height}px`)
    }

    await component
      .getByRole('checkbox', { name: 'Select row 1', exact: true })
      .check()
    await expect(
      component.getByText('1 rows selected', { exact: true }),
    ).toBeVisible()
    const all = component.getByRole('checkbox', {
      name: 'Select all rows',
      exact: true,
    })
    await expect(all).toHaveJSProperty('indeterminate', true)
    await all.check()
    await expect(
      component.getByText('200 rows selected', { exact: true }),
    ).toBeVisible()
    await all.uncheck()
    await expect(
      component.locator('tbody tr[aria-selected="true"]'),
    ).toHaveCount(0)
  })

  test('uses table tokens for headers, selected separators and editable inputs', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    await component.locator('.ui-table-panel').evaluate((element) => {
      for (const [name, value] of Object.entries({
        'header-bg': '#eef2ff',
        'header-text': '#172554',
        'selected-bg': '#dbeafe',
        'row-border': '#64748b',
        'selected-row-border': '#1e40af',
        'editor-bg': '#ffffff',
        'editor-border': '#94a3b8',
        'editor-focus-bg': '#eff6ff',
      })) {
        element.style.setProperty(`--ui-table-${name}`, value)
      }
    })
    const header = component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
    await expect(header).toHaveCSS('background-color', 'rgb(238, 242, 255)')
    await expect(header).toHaveCSS('color', 'rgb(23, 37, 84)')
    await header.getByRole('button', { name: /^Edit / }).click()
    const rows = component.locator('tbody tr[data-row-id]')
    await rows.nth(1).locator('td[data-column-id="date"]').click()
    await rows
      .nth(2)
      .locator('td[data-column-id="date"]')
      .click({ modifiers: ['Shift'] })
    const selectedCell = rows
      .nth(1)
      .locator('td[data-column-id="benchmark-series-0"]')
    await expect(selectedCell).toHaveCSS(
      'background-color',
      'rgb(219, 234, 254)',
    )
    await expect(selectedCell).toHaveCSS(
      'border-bottom-color',
      'rgb(30, 64, 175)',
    )
    await expect(
      rows.nth(3).locator('td[data-column-id="benchmark-series-0"]'),
    ).toHaveCSS('border-bottom-color', 'rgb(100, 116, 139)')
    const input = selectedCell.getByPlaceholder('value')
    await expect(input).toHaveCSS('border-top-color', 'rgb(148, 163, 184)')
    await input.focus()
    await expect(input).toHaveCSS('background-color', 'rgb(239, 246, 255)')
    await expect(input).toHaveCSS('outline-style', 'none')
  })

  test('starts editing explicitly and saves changes across series together', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    await component
      .getByRole('button', { name: 'Edit data', exact: true })
      .click()
    await expect(
      component.getByText('Changes are staged until saved'),
    ).toBeVisible()
    const saveAll = component.getByRole('button', {
      name: 'Save all changes',
      exact: true,
    })
    await expect(saveAll).toBeDisabled()
    const value = component
      .getByLabel(/^Value for benchmark-series-0 at /)
      .first()
    await value.fill('101')
    await component
      .getByLabel(/^Value for benchmark-series-1 at /)
      .first()
      .fill('202')
    await expect(value).toHaveClass(/ui-table__input--modified/)
    await expect(component.locator('.ui-table__checkbox').first()).toBeVisible()
    await saveAll.click()
    const saved = await component.getByTestId('saved-data').textContent()
    expect(JSON.parse(saved ?? '{}')).toMatchObject({
      'benchmark-series-0': [expect.objectContaining({ value: '101' })],
      'benchmark-series-1': [expect.objectContaining({ value: '202' })],
    })
    await expect(component.getByPlaceholder('value')).toHaveCount(0)
    await expect(
      component.getByRole('button', { name: 'Edit data', exact: true }),
    ).toBeVisible()
  })

  test('a value the user just emptied is recognised as an unsaved change', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    await component
      .getByRole('button', { name: 'Edit data', exact: true })
      .click()
    const saveAll = component.getByRole('button', {
      name: 'Save all changes',
      exact: true,
    })
    const value = component
      .getByLabel(/^Value for benchmark-series-0 at /)
      .first()
    await expect(value).not.toHaveValue('')
    await expect(value).not.toHaveClass(/ui-table__input--modified/)

    await value.fill('')
    await expect(value).toHaveClass(/ui-table__input--modified/)
    await expect(saveAll).toBeEnabled()
  })

  test('a value typed into an empty cell and taken out again is no change', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/EditableEmptyCell')
    await component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series' })
      .getByRole('button', { name: /^Edit / })
      .click()
    const value = component.getByPlaceholder('value')
    await expect(value).toHaveValue('')
    const save = component.getByRole('button', { name: 'Save', exact: true })

    await value.fill('5')
    await expect(value).toHaveClass(/ui-table__input--modified/)
    await expect(component.getByTestId('unsaved-count')).toHaveText(
      '1 not saved',
    )
    await expect(save).toBeEnabled()

    await value.fill('')
    await expect(value).not.toHaveClass(/ui-table__input--modified/)
    await expect(component.getByTestId('unsaved-count')).toHaveCount(0)
    await expect(save).toBeDisabled()
  })

  for (const viewportWidth of [1920, 1366]) {
    test(`the fields of a cell show what is in them at ${viewportWidth}px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: viewportWidth, height: 600 })
      const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
      await component
        .getByRole('button', { name: 'Edit data', exact: true })
        .click()
      const value = component
        .getByLabel(/^Value for benchmark-series-0 at /)
        .first()
      const quality = component
        .getByLabel(/^Flag quality for benchmark-series-0 at /)
        .first()
      const comment = component
        .getByLabel(/^Comment for benchmark-series-0 at /)
        .first()
      const widthOf = (id: string) =>
        component
          .locator(`thead th[data-column-id="${id}"]`)
          .last()
          .evaluate((header) => header.getBoundingClientRect().width)
      const others = ['benchmark-series-1', 'benchmark-series-2']
      const before = await Promise.all(others.map(widthOf))

      // A number that is longer than those of the column, and the longest
      // name of a quality
      await value.fill('-12345.678')
      await quality.selectOption('Persistent Unreliable')
      const sizes = await value.evaluate((input) => {
        const group = input.closest('.table-cell-editable')!
        const select = group.querySelector('select')!
        const text = group.querySelectorAll('input')[1]
        const context = document.createElement('canvas').getContext('2d')!
        const measure = (element: Element, value: string) => {
          context.font = getComputedStyle(element).font
          return context.measureText(value).width
        }
        const style = getComputedStyle(select)
        return {
          isValueCut: input.scrollWidth > input.clientWidth,
          // The room in the list, without its padding and its arrow
          qualityRoom:
            select.clientWidth -
            Number.parseFloat(style.paddingLeft) -
            Number.parseFloat(style.paddingRight) -
            16,
          qualityText: measure(select, 'Persistent Unreliable'),
          commentRoom: text.clientWidth - 14,
          commentText: measure(text, '0'.repeat(20)),
        }
      })
      expect(sizes.isValueCut).toBe(false)
      expect(sizes.qualityRoom).toBeGreaterThanOrEqual(sizes.qualityText)
      expect(sizes.commentRoom).toBeGreaterThanOrEqual(sizes.commentText - 1)
      await expect(comment).toBeVisible()
      // The other columns are as wide as they were
      expect(await Promise.all(others.map(widthOf))).toEqual(before)
    })
  }

  test('a change that is not saved has a bar and a bold number, and is counted', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    await component
      .getByRole('button', { name: 'Edit data', exact: true })
      .click()
    const values = component.getByLabel(/^Value for benchmark-series-0 at /)
    const first = values.first()
    await expect(component.getByTestId('unsaved-count')).toHaveCount(0)
    await expect(component.getByTestId('unsaved-total')).toHaveCount(0)
    const weight = (input: typeof first) =>
      input.evaluate((element) => getComputedStyle(element).fontWeight)
    expect(await weight(first)).toBe('400')

    await first.fill('101')
    await expect(first).toHaveClass(/ui-table__input--modified/)
    expect(await weight(first)).toBe('700')
    // A bar over the full height of the cell, flush with its left edge
    const bar = await first.evaluate((element) => {
      const group = element.closest('.table-cell-editable')!
      const style = getComputedStyle(group, '::before')
      const cell = group.closest('td')!
      return {
        width: style.width,
        left: style.left,
        height: Math.round(Number.parseFloat(style.height)),
        cellHeight: Math.round(cell.clientHeight),
        isColoured: style.backgroundColor !== 'rgba(0, 0, 0, 0)',
      }
    })
    expect(bar.width).toBe('4px')
    expect(bar.left).toBe('0px')
    expect(bar.height).toBe(bar.cellHeight)
    expect(bar.isColoured).toBe(true)
    // A cell that is not changed has no bar
    expect(
      await values
        .nth(1)
        .evaluate(
          (element) =>
            getComputedStyle(
              element.closest('.table-cell-editable')!,
              '::before',
            ).content,
        ),
    ).toBe('none')

    await expect(component.getByTestId('unsaved-count')).toHaveText(
      '1 not saved',
    )
    await expect(component.getByTestId('unsaved-total')).toHaveText(
      '1 not saved',
    )
    await values.nth(1).fill('102')
    await component
      .getByLabel(/^Comment for benchmark-series-1 at /)
      .first()
      .fill('Checked')
    await expect(component.getByTestId('unsaved-count')).toHaveText([
      '2 not saved',
      '1 not saved',
    ])
    await expect(component.getByTestId('unsaved-total')).toHaveText(
      '3 not saved',
    )
  })

  test('discards the editing session without saving changes', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    await component
      .getByRole('button', { name: 'Edit data', exact: true })
      .click()
    const value = component
      .getByLabel(/^Value for benchmark-series-0 at /)
      .first()
    const originalValue = await value.inputValue()
    await value.fill('101')
    await component
      .getByRole('button', { name: 'Discard all', exact: true })
      .click()
    await expect(component.getByTestId('saved-data')).toBeEmpty()
    await component
      .getByRole('button', { name: 'Edit data', exact: true })
      .click()
    await expect(
      component.getByLabel(/^Value for benchmark-series-0 at /).first(),
    ).toHaveValue(originalValue)
  })

  for (const viewportWidth of [1280, 800]) {
    test(`editing uses standard cell padding at ${viewportWidth}px`, async ({
      mount,
      page,
    }, testInfo) => {
      await page.setViewportSize({ width: viewportWidth, height: 800 })
      const component = await mount('table/TimeSeriesTable/EditableCell')
      const header = component
        .getByRole('columnheader')
        .filter({ hasText: 'Editable series' })
      await header.getByRole('button', { name: /^Edit / }).click()
      await expect(component.getByPlaceholder('value')).toBeVisible()
      await expect
        .poll(async () => {
          const editor = component.locator('.table-cell-editable')
          const editorRight = await editor.evaluate(
            (element) => element.getBoundingClientRect().right,
          )
          const commentRight = await component
            .getByPlaceholder('comment')
            .evaluate((element) => element.getBoundingClientRect().right)
          return editorRight - commentRight
        })
        .toBeLessThanOrEqual(1)
      await expect
        .poll(async () => {
          return component
            .locator('.table-cell-editable')
            .evaluate((element) => {
              const cell = element.closest('td')!
              const style = getComputedStyle(cell)
              return Math.abs(
                cell.getBoundingClientRect().width -
                  element.getBoundingClientRect().width -
                  parseFloat(style.paddingLeft) -
                  parseFloat(style.paddingRight),
              )
            })
        })
        .toBeLessThanOrEqual(2)
      await expect
        .poll(() =>
          component.locator('.table-cell-editable').evaluate((element) => {
            const cell = element.closest('td')!
            return parseFloat(getComputedStyle(cell).paddingLeft)
          }),
        )
        .toBeGreaterThan(0)
      await expect(header.getByRole('button', { name: 'Save' })).toBeVisible()
      await expect(header.getByRole('button', { name: 'Cancel' })).toBeVisible()
      await component.getByPlaceholder('comment').fill('Updated comment')
      if (viewportWidth === 1280) {
        await component.screenshot({
          path: testInfo.outputPath('time-series-editing.png'),
        })
      }
      await header.getByRole('button', { name: 'Cancel' }).click()
      await expect(component.getByPlaceholder('value')).toHaveCount(0)
    })
  }

  test('insert row buttons require a single selected row and explain their state', async ({
    mount,
    page,
  }) => {
    const component = await mount('table/TimeSeriesTable/NonEquidistantRows')
    const header = component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
    await header.getByRole('button', { name: /^Edit / }).click()

    const before = component.getByRole('button', {
      name: 'Insert row before selected row',
      exact: true,
    })
    const after = component.getByRole('button', {
      name: 'Insert row after selected row',
      exact: true,
    })
    const tooltip = page.getByRole('tooltip')
    const rows = component.locator('tbody tr[data-row-id]')

    await expect(before).toBeDisabled()
    await expect(after).toBeDisabled()
    await before.locator('..').hover()
    await expect(tooltip).toHaveText('First select a row')

    await rows.nth(0).locator('td[data-column-id="date"]').click()
    await expect(before).toBeEnabled()
    await expect(after).toBeEnabled()
    await before.locator('..').hover()
    await expect(tooltip).toHaveText('Insert row before selected row')
    await after.locator('..').hover()
    await expect(tooltip).toHaveText('Insert row after selected row')

    await rows
      .nth(1)
      .locator('td[data-column-id="date"]')
      .click({ modifiers: ['Shift'] })
    await expect(
      component.locator('tbody tr[aria-selected="true"]'),
    ).toHaveCount(2)
    await expect(before).toBeDisabled()
    await expect(after).toBeDisabled()
    await before.locator('..').hover()
    await expect(tooltip).toHaveText('Select only one row to insert a row')
    await after.locator('..').hover()
    await expect(tooltip).toHaveText('Select only one row to insert a row')
    await expect(rows).toHaveCount(3)

    await rows.nth(1).locator('td[data-column-id="date"]').click()
    await expect(before).toBeEnabled()
    await expect(after).toBeEnabled()
    await after.click()
    await expect(rows).toHaveCount(4)
  })

  async function insertRow(component: Locator) {
    const header = component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
    await header.getByRole('button', { name: /^Edit / }).click()
    await component
      .locator('tbody tr[data-row-id] td[data-column-id="date"]')
      .first()
      .click()
    await component
      .getByRole('button', {
        name: 'Insert row after selected row',
        exact: true,
      })
      .click()
    const date = component.getByRole('group', { name: 'Date for new row' })
    return { header, date }
  }

  test('saves an inserted row with its edited date and value', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/NonEquidistantRows')
    const { header, date } = await insertRow(component)
    await typeDate(date, '2025-01-01T00:01:45')
    await leaveDate(date)
    const row = component.locator(
      'tbody tr[data-row-id="2025-01-01T00:01:45.000Z"]',
    )
    await row.getByPlaceholder('value').fill('123')
    await header.getByRole('button', { name: 'Save', exact: true }).click()
    const saved = await component.getByTestId('saved-data').textContent()
    expect(JSON.parse(saved ?? '{}')).toMatchObject({
      'benchmark-series-0': [
        expect.objectContaining({
          date: '2025-01-01',
          time: '00:01:45',
          value: '123',
        }),
      ],
    })
  })

  test('saves all fields of a cell after a change of another series in its row', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    await component
      .getByRole('button', { name: 'Edit data', exact: true })
      .click()
    const field = (name: string, series: number, row: number) =>
      component
        .getByLabel(new RegExp(`^${name} for benchmark-series-${series} at `))
        .nth(row)
    const before = {
      value: await field('Value', 0, 0).inputValue(),
      comment: await field('Comment', 0, 1).inputValue(),
    }
    expect(before.value).not.toBe('')
    expect(before.comment).not.toBe('')

    await field('Value', 1, 0).fill('202')
    await field('Comment', 0, 0).fill('note')
    await field('Value', 1, 1).fill('203')
    await field('Value', 0, 1).fill('101')

    // Also what is in the fields, not only what is saved
    await expect(field('Value', 0, 0)).toHaveValue(before.value)
    await expect(field('Comment', 0, 1)).toHaveValue(before.comment)
    await component
      .getByRole('button', { name: 'Save all changes', exact: true })
      .click()
    const saved = JSON.parse(
      (await component.getByTestId('saved-data').textContent()) ?? '{}',
    )['benchmark-series-0'] as { comment: string }[]
    expect(saved).toHaveLength(2)
    expect(saved).toContainEqual(
      expect.objectContaining({
        value: before.value,
        flag: '9',
        comment: 'note',
      }),
    )
    expect(saved).toContainEqual(
      expect.objectContaining({
        value: '101',
        flag: '9',
        comment: before.comment,
      }),
    )
  })

  test('saves the cells with a change, not those that were only touched', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/NonEquidistantRows')
    const { header } = await insertRow(component)
    // A new row: a value is typed in and taken out again
    const added = component
      .locator('tr:has(.ui-table__date-field)')
      .getByPlaceholder('value')
    await added.fill('5')
    await added.fill('')
    // The rows that were there, in the order of the table
    const values = component
      .locator('tbody tr:not(:has(.ui-table__date-field))')
      .getByLabel(/^Value for benchmark-series-0 at /)
    await expect(values).toHaveCount(3)
    const before = await values.evaluateAll((inputs) =>
      inputs.map((input) => (input as HTMLInputElement).value),
    )
    // Changed, changed and typed back, and emptied
    await values.nth(0).fill('42')
    await values.nth(1).fill('77')
    await values.nth(1).fill(before[1])
    await values.nth(2).fill('')
    await expect(component.getByTestId('unsaved-count')).toHaveText(
      '2 not saved',
    )

    await header.getByRole('button', { name: 'Save', exact: true }).click()
    const saved = JSON.parse(
      (await component.getByTestId('saved-data').textContent()) ?? '{}',
    )['benchmark-series-0'] as { value: string }[]
    // The new value, and the cell that had a value and has none now;
    // not the new row that is empty, nor the value that was typed back
    expect(saved.map((event) => event.value).sort()).toEqual(['', '42'])
  })

  test('keeps staged edits when changing the date after entering a value', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/NonEquidistantRows')
    const { header, date } = await insertRow(component)
    await component
      .locator('tr:has(.ui-table__date-field)')
      .getByPlaceholder('value')
      .fill('123')
    await typeDate(date, '2025-01-01T00:01:45')
    await leaveDate(date)
    await header.getByRole('button', { name: 'Save', exact: true }).click()
    const saved = await component.getByTestId('saved-data').textContent()
    expect(JSON.parse(saved ?? '{}')['benchmark-series-0']).toEqual([
      expect.objectContaining({ time: '00:01:45', value: '123' }),
    ])
  })

  test('steps the date with the arrow keys and rejects duplicate timestamps', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/NonEquidistantRows')
    const { date } = await insertRow(component)
    const minute = date.getByRole('spinbutton', { name: 'minute' })
    const second = date.getByRole('spinbutton', { name: 'second' })
    const previous = [await minute.inputValue(), await second.inputValue()]
    await second.focus()
    await second.press('ArrowUp')
    await expect(second).toBeFocused()
    await expect(second).not.toHaveValue(previous[1])
    await second.press('ArrowDown')
    await expect(second).toHaveValue(previous[1])
    await typeDate(date, '2025-01-01T00:01:00')
    await leaveDate(date)
    await expect(component.getByRole('alert')).toContainText('already exists')
    await expect(minute).toHaveValue(previous[0])
    await expect(second).toHaveValue(previous[1])

    await second.press('Delete')
    await second.press('Enter')
    await expect(component.getByRole('alert')).toContainText('a valid date')
    await expect(second).toHaveValue(previous[1])
    await expect(
      component.locator('tr[data-row-id="2025-01-01T00:01:00.000Z"]'),
    ).toHaveCount(1)
  })

  test('shows loaded rows and date range in the status bar', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/EditableCell')
    const status = component.getByTestId('table-status')

    await expect(component.locator('.ui-table-panel__footer')).toHaveCSS(
      'min-height',
      '41px',
    )
    await expect(status.getByTestId('table-status-row-count')).toHaveText(
      '1 row loaded',
    )
    await expect(status.getByTestId('table-status-row-count')).toHaveCSS(
      'font-size',
      '12px',
    )
    await expect(status.getByTestId('table-status-series-count')).toHaveCount(0)
    const range = status.getByTestId('table-status-date-range').locator('time')
    await expect(range).toHaveCount(2)
    const dateChip = status
      .getByTestId('table-status-date-range')
      .locator('.table-status-bar__date-chip')
    await expect(dateChip).toHaveCount(1)
    await expect
      .poll(async () =>
        dateChip.evaluate((element) => getComputedStyle(element).fontSize),
      )
      .toBe(
        await status
          .getByTestId('table-status-row-count')
          .evaluate((element) => getComputedStyle(element).fontSize),
      )
    await expect(
      status
        .getByTestId('table-status-date-range')
        .locator('.table-status-bar__date-divider'),
    ).toHaveCount(1)
    await expect(
      status
        .getByTestId('table-status-date-range')
        .locator('.table-status-bar__date-divider'),
    ).toHaveCSS('margin-left', '8px')
    await expect(
      status.getByTestId('table-status-date-range'),
    ).not.toContainText('to')
    await expect(range.first()).toHaveAttribute(
      'datetime',
      '2025-01-01T00:00:00.000Z',
    )
    await expect(status.getByTestId('jump-to-first-loaded-row')).toBeVisible()
    await expect(status.getByTestId('jump-to-last-loaded-row')).toBeVisible()
    await expect(
      status.getByTestId('jump-to-first-loaded-row').locator('.mdi-page-first'),
    ).toHaveCount(1)
    await expect(
      status.getByTestId('jump-to-last-loaded-row').locator('.mdi-page-last'),
    ).toHaveCount(1)
    await expect(
      status.getByTestId('jump-to-first-loaded-row').locator('.mdi-page-first'),
    ).toHaveCSS('font-size', '15px')
    await expect(
      status.getByTestId('jump-to-last-loaded-row').locator('.mdi-page-last'),
    ).toHaveCSS('font-size', '15px')
    await expect(dateChip).toHaveCSS('height', '24px')
    await expect(
      status
        .getByTestId('jump-to-last-loaded-row')
        .locator('time + .mdi-page-last'),
    ).toHaveCount(1)
  })

  test('date chips jump to the first and last loaded rows', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    const scrollContainer = component.locator('.ui-table__viewport')
    const firstDate = '2025-01-01T00:00:00.000Z'
    const lastDate = '2025-01-01T03:19:00.000Z'

    await scrollContainer.evaluate((element) => {
      element.scrollTop = 0
    })
    await component.getByTestId('jump-to-first-loaded-row').click()
    await expect(
      component.locator(`tr[data-row-id="${firstDate}"]`),
    ).toBeInViewport()

    await component.getByTestId('jump-to-last-loaded-row').click()
    await expect(
      component.locator(`tr[data-row-id="${lastDate}"]`),
    ).toBeInViewport()
  })

  test('renders editors only for the selected editable series and saves edits', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/EditableCell')
    const statusActivity = component.getByTestId('table-status-activity')

    await expect(component.getByPlaceholder('value')).toHaveCount(0)
    const editableHeader = component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series' })
    await editableHeader.locator('button').click()

    await expect(component.getByPlaceholder('value')).toHaveCount(1)
    await expect(component.locator('tbody tr[data-row-id]')).toHaveAttribute(
      'aria-selected',
      'false',
    )
    await expect(component.locator('.table-cell-editable').first()).toHaveCSS(
      'z-index',
      'auto',
    )
    await expect(
      component.getByLabel('Value for editable-series at 1 Jan 2025, 00:00:00'),
    ).toHaveValue('12')
    const editedCell = component.locator('td:has(.table-cell-editable)').first()
    await expect(editedCell).toHaveCSS('padding-left', '10px')
    await expect(editedCell).toHaveCSS('padding-right', '10px')
    await expect(component.getByTestId('table-status-row-count')).toHaveCount(0)
    await expect(component.getByTestId('table-status-date-range')).toHaveCount(
      0,
    )
    await expect(statusActivity).toContainText('Tab / Enter: move fields')
    await expect(statusActivity).not.toContainText('Shift+Tab')
    await expect(statusActivity).not.toContainText('select row')
    const saveModifier = await getSaveModifier(component)
    await expect(statusActivity).not.toContainText('save column')
    await expect(statusActivity.locator('kbd')).toHaveText([
      'Tab',
      'Enter',
      saveModifier,
    ])
    const firstKey = statusActivity.locator('kbd').first()
    await expect(firstKey).toHaveCSS('height', '20px')
    await expect(firstKey).toHaveCSS('font-size', '11px')
    const keyCenter = await firstKey.evaluate((element) => {
      const bounds = element.getBoundingClientRect()
      return bounds.top + bounds.height / 2
    })
    const hintCenter = await statusActivity
      .locator('.table-status-bar__keyboard-hint > span')
      .first()
      .evaluate((element) => {
        const bounds = element.getBoundingClientRect()
        return bounds.top + bounds.height / 2
      })
    expect(Math.abs(keyCenter - hintCenter)).toBeLessThan(1)
    await expect(component.getByPlaceholder('value')).toHaveValue('12')
    await expect(component.getByPlaceholder('comment')).toHaveCount(1)
    await component.getByPlaceholder('value').focus()
    await component.getByPlaceholder('value').press('Tab')
    await expect(component.locator('select')).toBeFocused()
    await component.locator('select').press('Tab')
    await expect(component.getByPlaceholder('comment')).toBeFocused()
    await expect(
      component.getByRole('columnheader').filter({
        hasText: 'Read-only series',
      }),
    ).not.toContainText('Save')

    await component.getByPlaceholder('value').fill('18.5')
    await expect(statusActivity).toContainText(
      `${saveModifier}+Enter: save column`,
    )
    await component.getByRole('button', { name: 'Save' }).click()

    await expect(component.getByTestId('saved-data')).toContainText(
      '"value":"18.5"',
    )
    await expect(component.getByTestId('table-status-row-count')).toHaveText(
      '1 row loaded',
    )
    await expect(statusActivity).not.toContainText('Shift+Tab')
  })

  for (const [platform, modifier] of [
    ['MacIntel', '⌘'],
    ['Win32', 'Ctrl'],
    ['iPad', '⌘'],
  ]) {
    test(`save hint uses ${modifier} on ${platform}`, async ({
      mount,
      page,
    }) => {
      await page.addInitScript((value) => {
        Object.defineProperty(navigator, 'platform', { get: () => value })
      }, platform)
      const component = await mount('table/TimeSeriesTable/EditableCell')
      await component
        .getByRole('columnheader')
        .filter({ hasText: 'Editable series' })
        .getByRole('button', { name: /^Edit / })
        .click()
      await expect(
        component.getByTestId('table-status-activity'),
      ).not.toContainText('save column')
      await component.getByPlaceholder('value').fill('18.5')
      await expect(
        component.getByTestId('table-status-activity').locator('kbd'),
      ).toHaveText([
        'Tab',
        'Enter',
        isolated(modifier),
        isolated(modifier),
        'Enter',
      ])
    })
  }

  test('keyboard hints follow single-row, multi-row, and cleared selection', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    const header = component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
    const hints = component.getByTestId('table-status-activity')
    const selectModifier = await getSaveModifier(component)
    await expect(hints.locator('kbd')).toHaveCount(0)
    await header.getByRole('button', { name: /^Edit / }).click()
    await expect(hints).toContainText('Tab / Enter: move fields')
    await expect(hints).not.toContainText('save column')
    await expect(hints.locator('kbd')).toHaveText([
      'Tab',
      'Enter',
      selectModifier,
    ])

    const rows = component.locator('tbody tr[data-row-id]')
    await rows.nth(1).locator('td[data-column-id="date"]').click()
    await expect(hints).toContainText('Tab / Enter: cycle fields')
    await expect(hints).toContainText('Shift+Up / Down: extend selection')
    await expect(hints.locator('kbd')).toHaveText([
      'Tab',
      'Enter',
      'Shift',
      'Up',
      'Down',
      'Esc',
    ])

    await rows
      .nth(3)
      .locator('td[data-column-id="date"]')
      .click({ modifiers: ['Shift'] })
    await expect(hints).toContainText('Shift+Up / Down: adjust selection')
    await expect(hints).not.toContainText('extend selection')

    await rows.nth(1).locator('td[data-column-id="date"]').click()
    await expect(hints).toContainText('extend selection')
    await rows.nth(1).locator('td[data-column-id="date"]').click()
    await expect(hints).toContainText('Tab / Enter: move fields')
    await expect(hints.locator('kbd')).toHaveText([
      'Tab',
      'Enter',
      selectModifier,
    ])
    await header.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(hints.locator('kbd')).toHaveCount(0)
  })

  test('Escape clears row selection without leaving edit mode or discarding edits', async ({
    mount,
    page,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    const header = component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
    await header.getByRole('button', { name: /^Edit / }).click()

    const rows = component.locator('tbody tr[data-row-id]')
    const selectedRows = component.locator('tbody tr[aria-selected="true"]')
    const hints = component.getByTestId('table-status-activity')
    for (const focusTarget of ['row', 'field', 'header']) {
      await rows.nth(1).locator('td[data-column-id="date"]').click()
      await rows
        .nth(2)
        .locator('td[data-column-id="date"]')
        .click({ modifiers: ['Shift'] })
      await rows.nth(1).getByPlaceholder('comment').fill('Keep this edit')
      if (focusTarget === 'row') {
        await rows.nth(2).focus()
      } else if (focusTarget === 'field') {
        await rows.nth(2).getByPlaceholder('comment').focus()
      } else {
        await header.getByRole('button', { name: 'Save', exact: true }).focus()
      }
      await expect(hints).toContainText('Esc: deselect rows')
      await page.keyboard.press('Escape')
      await expect(selectedRows).toHaveCount(0)
      await expect(hints).not.toContainText('deselect rows')
      await expect(component.locator('.ui-table__input--active')).toHaveCount(0)
      await expect(rows.nth(1).getByPlaceholder('comment')).toHaveValue(
        'Keep this edit',
      )
      await expect(rows.nth(2).getByPlaceholder('comment')).toHaveValue(
        'Keep this edit',
      )
      await expect(
        header.getByRole('button', { name: 'Save', exact: true }),
      ).toBeEnabled()
      await rows
        .nth(4)
        .locator('td[data-column-id="date"]')
        .click({ modifiers: ['Shift'] })
      await expect(selectedRows).toHaveCount(1)
      await page.keyboard.press('Escape')
    }
  })

  test('selecting a date row confines Tab cycling to that row and can be undone', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    const header = component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
    await header.getByRole('button', { name: /^Edit / }).click()

    const rows = component.locator('tbody tr[data-row-id]')
    const selectedRow = rows.nth(2)
    const nextRow = rows.nth(3)
    await selectedRow.locator('td[data-column-id="date"]').click()
    await expect(selectedRow).toHaveAttribute('aria-selected', 'true')
    await expect(nextRow).toHaveAttribute('aria-selected', 'false')

    await selectedRow.getByPlaceholder('value').focus()
    await selectedRow.getByPlaceholder('value').press('Tab')
    await expect(selectedRow.locator('select')).toBeFocused()
    await selectedRow.locator('select').press('Tab')
    await expect(selectedRow.getByPlaceholder('comment')).toBeFocused()
    await selectedRow.getByPlaceholder('comment').press('Tab')
    await expect(selectedRow.getByPlaceholder('value')).toBeFocused()
    await expect(nextRow.getByPlaceholder('value')).not.toBeFocused()
    await expect(nextRow).toHaveAttribute('aria-selected', 'false')

    await selectedRow.locator('td[data-column-id="date"]').click()
    await expect(selectedRow).toHaveAttribute('aria-selected', 'false')
    await expect(nextRow).toHaveAttribute('aria-selected', 'false')
  })

  test('applies a changed field to shift-selected rows in the same series', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    const scrollContainer = component.locator('.ui-table__viewport')
    const header = component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
    await header.getByRole('button', { name: /^Edit / }).click()

    const rows = component.locator('tbody tr[data-row-id]')
    await expect.poll(() => rows.count()).toBeGreaterThan(5)
    const firstSelectedRow = rows.nth(1)
    const middleSelectedRow = rows.nth(2)
    const lastSelectedRow = rows.nth(3)
    const unselectedRow = rows.nth(4)
    const middleOriginalValue = await middleSelectedRow
      .getByPlaceholder('value')
      .inputValue()
    const middleOriginalFlag = await middleSelectedRow
      .locator('select')
      .inputValue()
    const middleOriginalComment = await middleSelectedRow
      .getByPlaceholder('comment')
      .inputValue()
    const unselectedValue = await unselectedRow
      .getByPlaceholder('value')
      .inputValue()

    await firstSelectedRow.locator('td').first().click()
    await lastSelectedRow
      .locator('td')
      .first()
      .click({ modifiers: ['Shift'] })
    expect(
      await component.evaluate(() => window.getSelection()?.toString() ?? ''),
    ).toBe('')

    await expect(firstSelectedRow).toHaveAttribute('aria-selected', 'true')
    await expect(middleSelectedRow).toHaveAttribute('aria-selected', 'true')
    await expect(lastSelectedRow).toHaveAttribute('aria-selected', 'true')
    await expect(unselectedRow).toHaveAttribute('aria-selected', 'false')

    const selectedBackground = await firstSelectedRow
      .locator('td:has(.table-cell-editable)')
      .first()
      .evaluate((element) => getComputedStyle(element).backgroundColor)
    const unselectedBackground = await unselectedRow
      .locator('td:has(.table-cell-editable)')
      .first()
      .evaluate((element) => getComputedStyle(element).backgroundColor)
    expect(selectedBackground).not.toBe(unselectedBackground)

    await firstSelectedRow.getByPlaceholder('value').focus()
    await expect(
      firstSelectedRow.locator('.ui-table__input--active'),
    ).toHaveCount(1)
    await expect(
      lastSelectedRow.locator('.ui-table__input--active'),
    ).toHaveCount(1)
    await expect(unselectedRow.locator('.ui-table__input--active')).toHaveCount(
      0,
    )

    const initialScrollTop = await scrollContainer.evaluate(
      (element) => element.scrollTop,
    )
    await firstSelectedRow.getByPlaceholder('value').press('Tab')
    await expect(firstSelectedRow.locator('select')).toBeFocused()
    await firstSelectedRow.locator('select').press('Tab')
    await expect(firstSelectedRow.getByPlaceholder('comment')).toBeFocused()
    await firstSelectedRow.getByPlaceholder('comment').press('Tab')
    await expect(firstSelectedRow.getByPlaceholder('value')).toBeFocused()
    await firstSelectedRow.getByPlaceholder('value').press('Shift+Tab')
    await expect(firstSelectedRow.getByPlaceholder('comment')).toBeFocused()
    await expect(firstSelectedRow).toHaveAttribute('aria-selected', 'true')
    await expect(middleSelectedRow).toHaveAttribute('aria-selected', 'true')
    await expect(lastSelectedRow).toHaveAttribute('aria-selected', 'true')
    await expect(scrollContainer).toHaveJSProperty(
      'scrollTop',
      initialScrollTop,
    )
    await expect(
      firstSelectedRow.locator('.ui-table__input--active'),
    ).toHaveCount(1)
    await expect(unselectedRow).toHaveAttribute('aria-selected', 'false')

    await middleSelectedRow
      .locator('td')
      .first()
      .click({ modifiers: ['ControlOrMeta'] })
    await expect(middleSelectedRow).toHaveAttribute('aria-selected', 'false')

    await firstSelectedRow.getByPlaceholder('value').fill('777')

    await expect(firstSelectedRow.getByPlaceholder('value')).toHaveValue('777')
    await expect(lastSelectedRow.getByPlaceholder('value')).toHaveValue('777')
    await expect(middleSelectedRow.getByPlaceholder('value')).toHaveValue(
      middleOriginalValue,
    )
    await expect(middleSelectedRow.locator('select')).toHaveValue(
      middleOriginalFlag,
    )
    await expect(middleSelectedRow.getByPlaceholder('comment')).toHaveValue(
      middleOriginalComment,
    )
    await expect(unselectedRow.getByPlaceholder('value')).toHaveValue(
      unselectedValue,
    )
  })

  test('Ctrl or Meta-click includes the cell anchor and toggles selected cells', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    await component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
      .getByRole('button', { name: /^Edit / })
      .click()

    const rows = component.locator('tbody tr[data-row-id]')
    const selectedRows = component.locator('tbody tr[aria-selected="true"]')
    const anchorField = rows.nth(1).getByPlaceholder('value')
    const targetField = rows.nth(3).getByPlaceholder('value')

    await anchorField.click()
    await expect(selectedRows).toHaveCount(0)
    await targetField.click({ modifiers: ['ControlOrMeta'] })
    await expect(selectedRows).toHaveCount(2)
    await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'true')
    await expect(rows.nth(2)).toHaveAttribute('aria-selected', 'false')
    await expect(rows.nth(3)).toHaveAttribute('aria-selected', 'true')

    await anchorField.click({ modifiers: ['ControlOrMeta'] })
    await expect(selectedRows).toHaveCount(1)
    await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'false')
    await expect(rows.nth(3)).toHaveAttribute('aria-selected', 'true')
  })

  test('clicking an editor outside selected rows clears selection and its anchor', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    await component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
      .getByRole('button', { name: /^Edit / })
      .click()

    const rows = component.locator('tbody tr[data-row-id]')
    const selectedRows = component.locator('tbody tr[aria-selected="true"]')
    for (const field of ['y', 'flagEdit', 'comment']) {
      await rows.nth(1).locator('td[data-column-id="date"]').click()
      await rows
        .nth(2)
        .locator('td[data-column-id="date"]')
        .click({ modifiers: ['Shift'] })
      await rows.nth(1).locator(`[data-edit-field="${field}"]`).click()
      await expect(selectedRows).toHaveCount(2)
      const outsideField = rows.nth(3).locator(`[data-edit-field="${field}"]`)
      await outsideField.click()
      await expect(outsideField).toBeFocused()
      await expect(selectedRows).toHaveCount(0)
      await expect(component.locator('.ui-table__input--active')).toHaveCount(0)
      await rows
        .nth(4)
        .locator('td[data-column-id="date"]')
        .click({ modifiers: ['Shift'] })
      await expect(selectedRows).toHaveCount(1)
      await expect(rows.nth(4)).toHaveAttribute('aria-selected', 'true')
      await rows
        .nth(5)
        .locator('td[data-column-id="date"]')
        .click({ modifiers: ['Shift'] })
      await expect(selectedRows).toHaveCount(2)
      await expect(rows.nth(4)).toHaveAttribute('aria-selected', 'true')
      await expect(rows.nth(5)).toHaveAttribute('aria-selected', 'true')
      await rows.nth(4).locator('td[data-column-id="date"]').click()
      await rows.nth(4).locator('td[data-column-id="date"]').click()
    }
  })

  for (const action of ['Save', 'Cancel']) {
    test(`${action} restores selectedDate without scrolling when edit mode ends`, async ({
      mount,
    }) => {
      const component = await mount('table/TimeSeriesTable/SelectedDateRow')
      const scrollContainer = component.locator('.ui-table__viewport')
      const initialSelectedRow = component.locator(
        'tbody tr[aria-selected="true"]',
      )
      await expect(initialSelectedRow).toHaveCount(1)
      const selectedDate = await initialSelectedRow.getAttribute('data-row-id')
      const originalScrollTop = await scrollContainer.evaluate(
        (element) => element.scrollTop,
      )
      const header = component
        .getByRole('columnheader')
        .filter({ hasText: 'Editable series 1' })
      await header.getByRole('button', { name: /^Edit / }).click()
      const otherRow = component
        .locator(`tbody tr[data-row-id]:not([data-row-id="${selectedDate}"])`)
        .first()
      await otherRow.locator('td[data-column-id="date"]').click()
      await otherRow.getByPlaceholder('value').fill('777')
      await scrollContainer.evaluate((element) => {
        element.scrollTop = 0
      })
      await expect(scrollContainer).toHaveJSProperty('scrollTop', 0)
      await header.getByRole('button', { name: action, exact: true }).click()
      await expect(component.getByPlaceholder('value')).toHaveCount(0)
      await expect(scrollContainer).toHaveJSProperty('scrollTop', 0)
      await scrollContainer.evaluate((element, scrollTop) => {
        element.scrollTop = scrollTop
      }, originalScrollTop)
      await expect(
        component.locator(`tr[data-row-id="${selectedDate}"]`),
      ).toHaveAttribute('aria-selected', 'true')
      await expect(
        component.locator('tbody tr[aria-selected="true"]'),
      ).toHaveCount(1)
    })
  }

  test('cycles selected-row fields across editable columns and highlights only the active column', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    for (const title of ['Editable series 2', 'Editable series 1']) {
      await component
        .getByRole('columnheader')
        .filter({ hasText: title })
        .getByRole('button', { name: /^Edit / })
        .click()
    }

    const rows = component.locator('tbody tr[data-row-id]')
    const firstSelectedRow = rows.nth(1)
    const lastSelectedRow = rows.nth(3)
    await firstSelectedRow.locator('td[data-column-id="date"]').click()
    await lastSelectedRow
      .locator('td[data-column-id="date"]')
      .click({ modifiers: ['Shift'] })

    const fields = firstSelectedRow.locator('[data-edit-field]')
    await expect(fields).toHaveCount(6)
    await fields.first().focus()
    for (const key of ['Tab', 'Shift+Tab', 'Enter']) {
      for (let step = 0; step < 6; step++) {
        const index = key === 'Shift+Tab' ? (6 - step) % 6 : step
        const field = fields.nth(index)
        await expect(field).toBeFocused()
        const seriesId = await field.getAttribute('data-edit-series-id')
        const fieldName = await field.getAttribute('data-edit-field')
        const highlighted = component.locator('.ui-table__input--active')
        await expect(highlighted).toHaveCount(3)
        for (const highlightedField of await highlighted.all()) {
          await expect(highlightedField).toHaveAttribute(
            'data-edit-series-id',
            seriesId!,
          )
          await expect(highlightedField).toHaveAttribute(
            'data-edit-field',
            fieldName!,
          )
        }
        await field.press(key)
      }
      await expect(fields.first()).toBeFocused()
    }
    await expect(firstSelectedRow).toHaveAttribute('aria-selected', 'true')
    await expect(lastSelectedRow).toHaveAttribute('aria-selected', 'true')
    await fields.first().blur()
    await expect(component.locator('.ui-table__input--active')).toHaveCount(0)
  })

  for (const modifier of ['Meta', 'Control']) {
    test(`${modifier}+Enter saves only the focused column and preserves other edits`, async ({
      mount,
    }) => {
      const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
      const firstHeader = component
        .getByRole('columnheader')
        .filter({ hasText: 'Editable series 1' })
      const secondHeader = component
        .getByRole('columnheader')
        .filter({ hasText: 'Editable series 2' })
      await firstHeader.getByRole('button', { name: /^Edit / }).click()
      await secondHeader.getByRole('button', { name: /^Edit / }).click()

      const firstRow = component.locator('tbody tr[data-row-id]').first()
      const firstValue = firstRow.getByPlaceholder('value').nth(0)
      const secondValue = firstRow.getByPlaceholder('value').nth(1)
      const hints = component.getByTestId('table-status-activity')
      const saveModifier = await getSaveModifier(component)
      await firstValue.focus()
      await expect(hints).not.toContainText('save column')
      await firstValue.press(`${modifier}+Enter`)
      await expect(firstValue).toBeFocused()
      await expect(
        firstHeader.getByRole('button', { name: 'Save', exact: true }),
      ).toBeDisabled()

      const originalValue = await firstValue.inputValue()
      await firstValue.fill('777')
      await expect(
        firstHeader.getByRole('button', { name: 'Save', exact: true }),
      ).toBeEnabled()
      await expect(
        secondHeader.getByRole('button', { name: 'Save', exact: true }),
      ).toBeDisabled()
      await expect(hints).toContainText(`${saveModifier}+Enter: save column`)
      await firstValue.fill(originalValue)
      await expect(
        firstHeader.getByRole('button', { name: 'Save', exact: true }),
      ).toBeDisabled()
      await expect(hints).not.toContainText('save column')
      await firstValue.fill('777')
      await secondValue.focus()
      await expect(hints).not.toContainText('save column')
      await secondValue.press(`${modifier}+Enter`)
      await expect(firstRow.getByPlaceholder('value')).toHaveCount(2)
      await expect(
        secondHeader.getByRole('button', { name: 'Save', exact: true }),
      ).toBeDisabled()
      await secondValue.fill('888')
      await firstValue.focus()
      await expect(hints).toContainText(`${saveModifier}+Enter: save column`)
      await firstValue.press(`${modifier}+Enter`)
      await expect(
        firstHeader.getByRole('button', { name: 'Save', exact: true }),
      ).toHaveCount(0)
      await expect(
        secondHeader.getByRole('button', { name: 'Save', exact: true }),
      ).toBeEnabled()
      const remainingValue = firstRow.getByPlaceholder('value')
      await expect(remainingValue).toHaveCount(1)
      await expect(remainingValue).toHaveValue('888')
      await remainingValue.press(`${modifier}+Enter`)
      await expect(component.getByPlaceholder('value')).toHaveCount(0)
      await expect(hints).not.toContainText('save column')
    })
  }

  test('Save and its hint follow actual value, comment, and flag changes', async ({
    mount,
  }) => {
    for (const [fieldName, changedValue] of [
      ['y', '777'],
      ['comment', 'Edited comment'],
      ['flagEdit', 'Unreliable'],
    ]) {
      const component = await mount(
        fieldName === 'flagEdit'
          ? 'table/TimeSeriesTable/Benchmark200Rows'
          : 'table/TimeSeriesTable/EditableCell',
      )
      const title =
        fieldName === 'flagEdit' ? 'Editable series 1' : 'Editable series'
      const header = component
        .getByRole('columnheader')
        .filter({ hasText: title })
      await header.getByRole('button', { name: /^Edit / }).click()
      const saveButton = header.getByRole('button', {
        name: 'Save',
        exact: true,
      })
      const hints = component.getByTestId('table-status-activity')
      const field = component
        .locator(`[data-edit-field="${fieldName}"]`)
        .first()
      const originalValue = await field.inputValue()
      await field.focus()
      await expect(saveButton).toBeDisabled()
      if (fieldName === 'flagEdit') {
        await field.selectOption(changedValue)
      } else {
        await field.fill(changedValue)
      }
      await expect(saveButton).toBeEnabled()
      await expect(hints).toContainText('save column')
      await field.blur()
      await expect(hints).not.toContainText('save column')
      await field.focus()
      await expect(hints).toContainText('save column')
      if (fieldName === 'flagEdit') {
        await field.selectOption(originalValue)
      } else {
        await field.fill(originalValue)
      }
      await expect(saveButton).toBeDisabled()
      await expect(hints).not.toContainText('save column')
    }
  })

  test('saving shortcut emits the focused column data', async ({ mount }) => {
    const component = await mount('table/TimeSeriesTable/EditableCell')
    await component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series' })
      .getByRole('button', { name: /^Edit / })
      .click()
    const value = component.getByPlaceholder('value')
    await value.fill('18.5')
    await value.press('Control+Enter')
    await expect(component.getByTestId('saved-data')).toContainText(
      '"value":"18.5"',
    )
    await expect(component.getByPlaceholder('value')).toHaveCount(0)
  })

  test('Enter advances through edit fields and into the next unselected row', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    await component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
      .getByRole('button', { name: /^Edit / })
      .click()

    const rows = component.locator('tbody tr[data-row-id]')
    const fields = rows.first().locator('[data-edit-field]')
    await fields.first().focus()
    for (let index = 0; index < 3; index++) {
      await expect(fields.nth(index)).toBeFocused()
      await fields.nth(index).press('Enter')
    }
    await expect(rows.nth(1).getByPlaceholder('value')).toBeFocused()
    await expect(
      component.locator('tbody tr[aria-selected="true"]'),
    ).toHaveCount(0)
  })

  test('Shift+Arrow extends and shrinks row selection while preserving the focused field', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    await component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
      .getByRole('button', { name: /^Edit / })
      .click()

    const rows = component.locator('tbody tr[data-row-id]')
    const originalFlag = await rows.nth(2).locator('select').inputValue()
    await rows.nth(2).locator('select').focus()
    for (const [from, to, key, count] of [
      [2, 3, 'Shift+ArrowDown', 2],
      [3, 4, 'Shift+ArrowDown', 3],
      [4, 3, 'Shift+ArrowUp', 2],
      [3, 2, 'Shift+ArrowUp', 1],
      [2, 1, 'Shift+ArrowUp', 2],
      [1, 0, 'Shift+ArrowUp', 3],
      [0, 0, 'Shift+ArrowUp', 3],
    ] as const) {
      await rows.nth(from).locator('select').press(key)
      await expect(rows.nth(to).locator('select')).toBeFocused()
      await expect(rows.nth(to)).toHaveAttribute('aria-selected', 'true')
      await expect(
        component.locator('tbody tr[aria-selected="true"]'),
      ).toHaveCount(count)
      await expect(rows.nth(2)).toHaveAttribute('aria-selected', 'true')
      await expect(rows.nth(2).locator('select')).toHaveValue(originalFlag)
    }
    await rows.nth(1).getByPlaceholder('value').fill('777')
    await expect(rows.nth(2).getByPlaceholder('value')).toHaveValue('777')
    await expect(rows.nth(3).getByPlaceholder('value')).not.toHaveValue('777')
  })

  test('Arrow keys navigate value and comment fields without changing data', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    await component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
      .getByRole('button', { name: /^Edit / })
      .click()
    const rows = component.locator('tbody tr[data-row-id]')
    const firstValue = rows.first().getByPlaceholder('value')
    const originalValue = await firstValue.inputValue()
    await firstValue.focus()
    await firstValue.press('ArrowDown')
    await expect(rows.nth(1).getByPlaceholder('value')).toBeFocused()
    await expect(firstValue).toHaveValue(originalValue)
    await rows.nth(1).getByPlaceholder('comment').focus()
    await rows.nth(1).getByPlaceholder('comment').press('ArrowUp')
    await expect(rows.first().getByPlaceholder('comment')).toBeFocused()
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(0)
    await expect(
      component.getByRole('button', { name: 'Save', exact: true }),
    ).toBeDisabled()
  })

  test('Shift+Arrow selects rows after a date click without focusing an editor', async ({
    mount,
    page,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    await component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
      .getByRole('button', { name: /^Edit / })
      .click()

    const rows = component.locator('tbody tr[data-row-id]')
    await rows.nth(2).getByPlaceholder('value').focus()
    await rows.nth(2).locator('td[data-column-id="date"]').click()
    await expect(rows.nth(2)).toBeFocused()
    for (const [key, rowIndex, count] of [
      ['Shift+ArrowDown', 3, 2],
      ['Shift+ArrowDown', 4, 3],
      ['Shift+ArrowUp', 3, 2],
      ['Shift+ArrowUp', 2, 1],
      ['Shift+ArrowUp', 1, 2],
    ] as const) {
      await page.keyboard.press(key)
      await expect(rows.nth(rowIndex)).toBeFocused()
      await expect(rows.nth(rowIndex)).toHaveAttribute('aria-selected', 'true')
      await expect(
        component.locator('tbody tr[aria-selected="true"]'),
      ).toHaveCount(count)
      await expect(component.locator('.ui-table__input--active')).toHaveCount(0)
    }
    await rows.nth(4).locator('td[data-column-id="date"]').click()
    await page.keyboard.press('Shift+ArrowUp')
    await expect(rows.nth(3)).toBeFocused()
    await expect(rows.nth(3)).toHaveAttribute('aria-selected', 'true')
    await expect(rows.nth(4)).toHaveAttribute('aria-selected', 'true')
    await expect(rows.nth(2)).toHaveAttribute('aria-selected', 'false')
  })

  test('Shift+Arrow selects the next row beyond the rendered virtual rows', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    await component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
      .getByRole('button', { name: /^Edit / })
      .click()

    const renderedRows = component.locator('tbody tr[data-row-id]')
    const firstRenderedDate = await renderedRows
      .first()
      .getAttribute('data-row-id')
    const lastRenderedDate = await renderedRows
      .last()
      .getAttribute('data-row-id')
    const direction =
      new Date(lastRenderedDate!) < new Date(firstRenderedDate!) ? -1 : 1
    const nextDate = new Date(
      new Date(lastRenderedDate!).getTime() + direction * 60_000,
    ).toISOString()
    const nextRow = component.locator(`tr[data-row-id="${nextDate}"]`)
    await expect(nextRow).toHaveCount(0)
    const currentField = component
      .locator(`tr[data-row-id="${lastRenderedDate}"]`)
      .getByPlaceholder('comment')
    await currentField.focus()
    await currentField.press('Shift+ArrowDown')
    await expect(nextRow.getByPlaceholder('comment')).toBeFocused()
    await expect(nextRow).toHaveAttribute('aria-selected', 'true')
    await expect(nextRow).toBeInViewport()
  })

  test('renders editors when the second column is edited first', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    const rows = component.locator('tbody tr[data-row-id]')
    const secondColumnEditors = component.locator(
      'tbody tr[data-row-id] td[data-column-id="benchmark-series-1"] [data-edit-field="y"]',
    )
    const secondHeader = component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 2' })

    await expect.poll(() => rows.count()).toBeGreaterThan(0)
    await expect(secondColumnEditors).toHaveCount(0)
    await secondHeader.getByRole('button', { name: /^Edit / }).click()

    await expect(secondColumnEditors.first()).toBeVisible()
    await expect(
      rows.locator(
        'td[data-column-id="benchmark-series-1"]:not(:has([data-edit-field="y"]))',
      ),
    ).toHaveCount(0)
    await expect(
      component.locator(
        'tbody tr[data-row-id] td[data-column-id="benchmark-series-0"] [data-edit-field="y"]',
      ),
    ).toHaveCount(0)
  })

  test('cancel reuses read-only cells and discards the edited value', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    const visibleRows = component.locator('tbody tr:has(td:not([colspan]))')
    const readOnlyCell = component.locator('.table-cell-with-flag').first()
    const originalCell = await readOnlyCell.elementHandle()
    const originalValue = await readOnlyCell.locator('.value').textContent()
    const header = component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })

    await header.getByRole('button', { name: /^Edit / }).click()
    await expect(component.getByPlaceholder('value')).toHaveCount(
      await visibleRows.count(),
    )
    expect(await visibleRows.count()).toBeLessThan(200)
    await expect(readOnlyCell).toBeHidden()
    expect(await originalCell!.evaluate((element) => element.isConnected)).toBe(
      true,
    )

    await component.getByPlaceholder('value').first().fill('999.5')
    await component.getByPlaceholder('value').first().blur()
    await header.getByRole('button', { name: 'Cancel', exact: true }).click()

    await expect(component.getByPlaceholder('value')).toHaveCount(0)
    await expect(readOnlyCell).toBeVisible()
    await expect(readOnlyCell.locator('.value')).toHaveText(originalValue!)
    expect(await originalCell!.evaluate((element) => element.isConnected)).toBe(
      true,
    )

    await header.getByRole('button', { name: /^Edit / }).click()
    await expect(component.getByPlaceholder('value').first()).toHaveValue(
      originalValue!.trim(),
    )
  })

  test('does not request more rows at table boundaries by default', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/Benchmark200Rows')
    const scrollContainer = component.locator('.ui-table__viewport')
    for (const boundary of ['bottom', 'top']) {
      await scrollContainer.evaluate((element, edge) => {
        element.scrollTop = edge === 'bottom' ? element.scrollHeight : 0
        element.dispatchEvent(new Event('scroll'))
      }, boundary)
      await expect(component.getByTestId('load-more-direction')).toBeEmpty()
      await expect(component.getByTestId('load-more-count')).toHaveText('0')
    }
  })

  test('requests more rows at each virtual table boundary', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/LoadMore200Rows')
    const scrollContainer = component.locator('.ui-table__viewport')

    await expect
      .poll(() => component.locator('tbody tr:has(td:not([colspan]))').count())
      .toBeGreaterThan(0)

    await scrollContainer.evaluate((element: HTMLElement) => {
      element.scrollTop = element.scrollHeight
      element.dispatchEvent(new Event('scroll'))
    })
    await expect(component.getByTestId('load-more-direction')).toHaveText(
      'before',
    )

    await scrollContainer.evaluate((element: HTMLElement) => {
      element.scrollTop = 0
      element.dispatchEvent(new Event('scroll'))
    })
    await expect(component.getByTestId('load-more-direction')).toHaveText(
      'after',
    )
  })

  // The button is in the status line; it floated over the rows before
  function arrow(button: Locator, direction: string) {
    return button.locator(`.mdi-arrow-${direction}`)
  }

  for (const width of [1280, 390]) {
    test(`the status line goes back to the selected date at ${width}px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 })
      const component = await mount('table/TimeSeriesTable/SelectedDateRow')
      const selectedRow = component.locator('tbody tr[aria-selected="true"]')
      const returnButton = component.getByTestId('return-to-selected-date')
      const scrollContainer = component.locator('.ui-table__viewport')
      await expect(selectedRow).toHaveAttribute(
        'data-row-id',
        '2025-01-01T02:30:00.000Z',
      )
      await expect(selectedRow).toBeInViewport()
      await expect(returnButton).toBeVisible()
      await expect(returnButton.locator('.mdi-clock-outline')).toHaveCount(1)
      await expect(
        component.getByTestId('table-status').locator('.table-date-return'),
      ).toHaveCount(0)
      await expect(component.locator('.table-date-return')).toHaveCount(0)

      for (const direction of ['up', 'down']) {
        await scrollContainer.evaluate((element, edge) => {
          element.scrollTop = edge === 'up' ? element.scrollHeight : 0
          element.dispatchEvent(new Event('scroll'))
        }, direction)
        await expect(arrow(returnButton, direction)).toHaveCount(1)
        await expect(returnButton).toHaveText(/^\d\d:\d\d$/)
        await expect(returnButton.locator('time')).toHaveAttribute(
          'datetime',
          '2025-01-01T02:30:00.000Z',
        )
        // In the status line, not over the rows
        expect(
          await returnButton.evaluate((element) => {
            const rows = element
              .closest('.table-container')!
              .querySelector('.ui-table__viewport')!
              .getBoundingClientRect()
            return element.getBoundingClientRect().top >= rows.bottom
          }),
        ).toBe(true)
        // From elsewhere: the pointer is still on the button after its click
        await page.mouse.move(0, 0)
        await returnButton.hover()
        await expect(
          page.getByRole('tooltip', { name: /^Go to: selected time, / }),
        ).toBeVisible()
        await returnButton.click()
        await expect(selectedRow).toBeInViewport()
        await expect(arrow(returnButton, direction)).toHaveCount(0)
      }
    })
  }

  for (const direction of ['up', 'down']) {
    test(`the arrow to the selected date appears when its row starts crossing the ${direction} edge`, async ({
      mount,
    }) => {
      const component = await mount('table/TimeSeriesTable/SelectedDateRow')
      const scrollContainer = component.locator('.ui-table__viewport')
      await scrollContainer.evaluate((element, edge) => {
        const row = element.querySelector(
          'tr[data-row-id="2025-01-01T02:30:00.000Z"]',
        )!
        const header = element.querySelector('thead')!
        const rowBounds = row.getBoundingClientRect()
        element.scrollTop +=
          edge === 'up'
            ? rowBounds.top - header.getBoundingClientRect().bottom - 2
            : rowBounds.bottom - element.getBoundingClientRect().bottom + 2
      }, direction)
      const returnButton = component.getByTestId('return-to-selected-date')
      await expect(returnButton.locator('.mdi-clock-outline')).toHaveCount(1)
      await scrollContainer.evaluate((element, edge) => {
        element.scrollTop += edge === 'up' ? 4 : -4
      }, direction)
      await expect(arrow(returnButton, direction)).toHaveCount(1)
      expect(
        await scrollContainer.evaluate((element, edge) => {
          const rowBounds = element
            .querySelector('tr[data-row-id="2025-01-01T02:30:00.000Z"]')!
            .getBoundingClientRect()
          const headerBottom = element
            .querySelector('thead')!
            .getBoundingClientRect().bottom
          return edge === 'up'
            ? rowBounds.bottom > headerBottom
            : rowBounds.top < element.getBoundingClientRect().bottom
        }, direction),
      ).toBe(true)
      await scrollContainer.evaluate((element, edge) => {
        element.scrollTop += edge === 'up' ? 100 : -100
      }, direction)
      await expect(arrow(returnButton, direction)).toHaveCount(1)
    })
  }

  test('the button to the selected date tracks selectedDate rather than highlighted edit rows', async ({
    mount,
  }) => {
    const component = await mount('table/TimeSeriesTable/SelectedDateRow')
    await component
      .getByRole('columnheader')
      .filter({ hasText: 'Editable series 1' })
      .getByRole('button', { name: /^Edit / })
      .click()
    const scrollContainer = component.locator('.ui-table__viewport')
    await scrollContainer.evaluate((element) => {
      element.scrollTop = 0
    })
    await component
      .locator('tbody tr[data-row-id]')
      .first()
      .locator('td[data-column-id="date"]')
      .click()
    await scrollContainer.evaluate((element) =>
      element.dispatchEvent(new Event('scroll')),
    )
    const returnButton = component.getByTestId('return-to-selected-date')
    await expect(arrow(returnButton, 'down')).toHaveCount(1)
    await returnButton.click()
    await expect(
      component.locator('tr[data-row-id="2025-01-01T02:30:00.000Z"]'),
    ).toBeInViewport()
    await expect(arrow(returnButton, 'down')).toHaveCount(0)
  })

  for (const benchmark of [
    {
      name: 'incremental',
      story: 'IncrementalPageLoadBenchmark',
    },
    {
      name: 'full rebuild',
      story: 'FullRebuildPageLoadBenchmark',
    },
  ]) {
    test(`benchmarks repeated page loads with ${benchmark.name}`, async ({
      mount,
      page,
    }) => {
      test.setTimeout(120_000)
      const component = await mount(`table/TimeSeriesTable/${benchmark.story}`)
      const scrollContainer = component.locator('.ui-table__viewport')
      const pageSize = 5_000
      const loadCount = 4
      const latencies: number[] = []
      const rowHeight = await component
        .locator('tbody tr[data-row-id]')
        .first()
        .evaluate((element) => element.getBoundingClientRect().height)

      await expect
        .poll(() =>
          component.locator('tbody tr:has(td:not([colspan]))').count(),
        )
        .toBeGreaterThan(0)

      for (let pageIndex = 1; pageIndex <= loadCount; pageIndex++) {
        const startedAt = await page.evaluate(() => performance.now())
        await scrollContainer.evaluate((element: HTMLElement) => {
          element.scrollTop = 0
          element.dispatchEvent(new Event('scroll'))
        })

        await expect(component.getByTestId('load-more-direction')).toHaveText(
          'after',
        )
        await expect(component.getByTestId('loaded-row-count')).toHaveText(
          String(10_000 + pageIndex * pageSize),
        )
        await expect(component.getByTestId('load-more-count')).toHaveText(
          String(pageIndex),
        )
        await expect
          .poll(() => scrollContainer.evaluate((element) => element.scrollTop))
          .toBeGreaterThanOrEqual(pageSize * rowHeight)
        await expect(component.getByTestId('is-loading-more')).toHaveText(
          'false',
        )

        latencies.push(
          await page.evaluate((start) => performance.now() - start, startedAt),
        )
      }

      const totalLatency = latencies.reduce(
        (total, latency) => total + latency,
        0,
      )
      console.info(
        `[table page-load benchmark] ${benchmark.name}: ${loadCount} pages to ${10 + loadCount * (pageSize / 1_000)}k rows, total ${totalLatency.toFixed(1)}ms, mean ${(totalLatency / loadCount).toFixed(1)}ms, max ${Math.max(...latencies).toFixed(1)}ms`,
      )
    })
  }

  for (const rowCount of [200, 1000, 2000]) {
    test(`benchmark story renders ${rowCount} rows with five editable series`, async ({
      mount,
      page,
    }) => {
      test.setTimeout(120_000)
      const component = await mount(
        `table/TimeSeriesTable/Benchmark${rowCount}Rows`,
      )

      const visibleRows = component.locator('tbody tr:has(td:not([colspan]))')
      await expect.poll(() => visibleRows.count()).toBeGreaterThan(0)
      expect(await visibleRows.count()).toBeLessThan(rowCount)
      await expect(component.getByPlaceholder('value')).toHaveCount(0)

      for (let column = 1; column <= 5; column++) {
        await component
          .getByRole('columnheader')
          .filter({ hasText: `Editable series ${column}` })
          .getByRole('button', { name: /^Edit / })
          .click()
        await expect
          .poll(() => component.getByPlaceholder('value').count())
          .toBeGreaterThan(0)
        expect(await component.getByPlaceholder('value').count()).toBeLessThan(
          rowCount * column,
        )
      }

      expect(await component.getByPlaceholder('comment').count()).toBeLessThan(
        rowCount * 5,
      )
    })
  }
})
