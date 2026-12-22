import { test, expect, type Locator } from '@playwright/test'

// Prototypes for the ui-sdk.dev + Tailwind component library (spike #2413)

async function height(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Element has no bounding box')
  return box.height
}

async function background(locator: Locator) {
  return locator.evaluate((el) => getComputedStyle(el).backgroundColor)
}

test.describe('UiButton', () => {
  test('is compact for a mouse and 44px for touch', async ({ mount }) => {
    const compact = await mount('ui/button/UiButton/Variants', {
      density: 'compact',
    })
    const button = compact.getByRole('button', { name: 'Filled' })
    expect(await height(button)).toBe(32)

    const touch = await mount('ui/button/UiButton/Variants', {
      density: 'touch',
    })
    expect(
      await height(touch.getByRole('button', { name: 'Filled' })),
    ).toBeGreaterThanOrEqual(44)
  })

  test('follows the light and dark theme', async ({ mount }) => {
    const light = await mount('ui/button/UiButton/Variants', {
      theme: 'light',
    })
    const lightBg = await background(
      light.getByRole('button', { name: 'Filled' }),
    )
    const dark = await mount('ui/button/UiButton/Variants', { theme: 'dark' })
    const darkBg = await background(
      dark.getByRole('button', { name: 'Filled' }),
    )
    expect(lightBg).toBe('rgb(24, 103, 192)')
    expect(darkBg).toBe('rgb(33, 150, 243)')
  })

  test('clicks, and stays disabled when disabled', async ({ mount }) => {
    const component = await mount('ui/button/UiButton/Variants')
    await component.getByRole('button', { name: 'Filled' }).click()
    await expect(component.getByTestId('clicks')).toHaveText('1')
    await expect(
      component.getByRole('button', { name: 'Disabled' }),
    ).toBeDisabled()
  })

  test('is pending while its click handler runs', async ({ mount }) => {
    const component = await mount('ui/button/UiButton/Pending')
    const save = component.getByRole('button', { name: 'Save' })
    await save.click()
    await expect(save).toHaveAttribute('data-pending')
    await expect(save).toHaveAttribute('aria-busy', 'true')
    await component.getByRole('button', { name: 'Finish' }).click()
    await expect(component.getByTestId('done')).toHaveText('true')
    await expect(save).not.toHaveAttribute('data-pending')
  })
})

test.describe('UiMenu', () => {
  test('opens a nested menu with the keyboard', async ({ mount, page }) => {
    const component = await mount('ui/menu/UiMenu/Nested')
    const trigger = component.getByRole('button', { name: 'Actions' })
    await trigger.focus()
    await page.keyboard.press('Enter')

    const menu = page.getByRole('menu').first()
    await expect(menu).toBeVisible()
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByRole('menuitem', { name: 'Refresh' })).toBeFocused()

    // Down to the submenu trigger, skipping the separator, then into it
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await expect(
      page.getByRole('menuitem', { name: 'Export as' }),
    ).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('menuitem', { name: 'CSV' })).toBeFocused()
    await expect(
      page.getByRole('menuitem', { name: 'PI-XML' }),
    ).toHaveAttribute('aria-disabled', 'true')

    // Escape closes only the submenu
    await expect(page.getByRole('menu')).toHaveCount(2)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(1)
    await expect(
      page.getByRole('menuitem', { name: 'Export as' }),
    ).toBeFocused()

    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(component.getByTestId('action')).toHaveText('xlsx')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('chooses an item with the pointer', async ({ mount, page }) => {
    const component = await mount('ui/menu/UiMenu/Nested')
    await component.getByRole('button', { name: 'Actions' }).click()
    await page.getByRole('menuitem', { name: 'Download' }).click()
    await expect(component.getByTestId('action')).toHaveText('download')
  })

  test('has 44px items for touch', async ({ mount, page }) => {
    const component = await mount('ui/menu/UiMenu/Nested', {
      density: 'touch',
      theme: 'dark',
    })
    await component.getByRole('button', { name: 'Actions' }).click()
    const item = page.getByRole('menuitem', { name: 'Refresh' })
    expect(await height(item)).toBeGreaterThanOrEqual(44)
    expect(await background(page.getByRole('menu'))).toBe('rgb(33, 33, 33)')
  })
})

test.describe('UiSelect', () => {
  test('selects with the keyboard', async ({ mount, page }) => {
    const component = await mount('ui/select/UiSelect/Default')
    const trigger = component.getByRole('combobox', { name: 'Parameter' })
    await expect(trigger).toHaveText('Choose a parameter')
    await trigger.focus()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('listbox')).toBeVisible()
    await expect(
      page.getByRole('option', { name: 'Temperature' }),
    ).toHaveAttribute('aria-disabled', 'true')

    // Typeahead
    await page.keyboard.type('pre')
    await page.keyboard.press('Enter')
    await expect(component.getByTestId('value')).toHaveText('precipitation')
    await expect(trigger).toHaveText('Precipitation')
    await expect(page.getByRole('listbox')).toHaveCount(0)
  })

  test('selects with the pointer', async ({ mount, page }) => {
    const component = await mount('ui/select/UiSelect/Default')
    await component.getByRole('combobox', { name: 'Parameter' }).click()
    await page.getByRole('option', { name: 'Discharge' }).click()
    await expect(component.getByTestId('value')).toHaveText('discharge')
  })

  test('is compact for a mouse and 44px for touch', async ({ mount }) => {
    const compact = await mount('ui/select/UiSelect/Default')
    expect(await height(compact.getByRole('combobox'))).toBe(32)
    const touch = await mount('ui/select/UiSelect/Default', {
      density: 'touch',
    })
    expect(await height(touch.getByRole('combobox'))).toBeGreaterThanOrEqual(44)
  })

  test('uses MDI font icons', async ({ mount }) => {
    const component = await mount('ui/select/UiSelect/Default')
    const chevron = component.locator('.mdi-chevron-down')
    await expect(chevron).toBeVisible()
    await expect(chevron).toHaveAttribute('aria-hidden', 'true')
    const fontFamily = await chevron.evaluate(
      (el) => getComputedStyle(el, '::before').fontFamily,
    )
    expect(fontFamily).toContain('Material Design Icons')
    await expect
      .poll(() =>
        chevron.evaluate(async () => {
          await document.fonts.ready
          return document.fonts.check('16px "Material Design Icons"')
        }),
      )
      .toBe(true)
  })

  test('shows a focus ring for keyboard focus', async ({ mount, page }) => {
    const component = await mount('ui/select/UiSelect/Default')
    const trigger = component.getByRole('combobox', { name: 'Parameter' })
    await page.keyboard.press('Tab')
    await expect(trigger).toBeFocused()
    expect(
      await trigger.evaluate((el) => getComputedStyle(el).outlineStyle),
    ).toBe('solid')
  })
})

test.describe('UiTable', () => {
  test('renders without optional table features', async ({ mount }) => {
    const component = await mount('ui/table/UiTable/Basic')
    await expect(component.getByRole('row')).toHaveCount(5)
    await expect(component.getByRole('button')).toHaveCount(0)
    await expect(
      component.getByRole('cell', { name: 'Alphen', exact: true }),
    ).toBeVisible()
  })

  test('sorts rows and selects a row', async ({ mount }) => {
    const component = await mount('ui/table/UiTable/SortableSelectable')
    const table = component.getByRole('table', { name: 'Stations' })
    const rows = table.locator('tbody > tr:not([aria-hidden="true"])')

    await component
      .getByRole('button', { name: 'Station', exact: true })
      .click()
    await component
      .getByRole('button', { name: 'Station', exact: true })
      .click()
    await expect(rows.first()).toContainText('Utrecht')

    const delftRow = table.getByRole('row', { name: /Delft/ })
    await delftRow.getByRole('cell', { name: 'Delft', exact: true }).click()
    await expect(delftRow).toHaveAttribute('aria-selected', 'true')
  })

  test('supports keyboard, checkbox and shift-range selection', async ({
    mount,
  }) => {
    const component = await mount('ui/table/UiTable/SortableSelectable')
    const alphen = component.getByRole('row', { name: /Alphen/ })
    const gouda = component.getByRole('row', { name: /Gouda/ })
    await alphen.focus()
    await alphen.press('Space')
    await expect(alphen).toHaveAttribute('aria-selected', 'true')
    await gouda.getByRole('cell', { name: 'Gouda', exact: true }).click({
      modifiers: ['Shift'],
    })
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(3)
    const utrecht = component.getByRole('row', { name: /Utrecht/ })
    await component
      .getByRole('checkbox', { name: 'Select row 4', exact: true })
      .click()
    await expect(utrecht).toHaveAttribute('aria-selected', 'true')
    await utrecht.focus()
    await utrecht.press('Enter')
    await expect(utrecht).toHaveAttribute('aria-selected', 'false')
  })

  test('selects all rows and clears selection explicitly', async ({
    mount,
  }) => {
    const component = await mount('ui/table/UiTable/SortableSelectable')
    const selectAll = component.getByRole('checkbox', {
      name: 'Select all rows',
    })
    await selectAll.check()
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(4)
    await expect(
      component.getByText('4 selected', { exact: true }),
    ).toBeVisible()
    await component.getByRole('button', { name: 'Clear selection' }).click()
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(0)
    await expect(selectAll).not.toBeChecked()
  })

  test('navigates cells and extends or shrinks selection from the keyboard', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/table/UiTable/SortableSelectable')
    const row = (name: string) =>
      component.getByRole('row', { name: new RegExp(name) })
    await row('Alphen')
      .getByRole('cell', { name: 'Alphen', exact: true })
      .click()
    await page.keyboard.press('ArrowDown')
    await expect(
      row('Delft').getByRole('cell', { name: 'Delft', exact: true }),
    ).toBeFocused()
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(1)
    await page.keyboard.press('Shift+ArrowDown')
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(2)
    await expect(row('Delft')).toHaveAttribute('aria-selected', 'true')
    await expect(row('Gouda')).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Shift+ArrowUp')
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(1)
    await expect(row('Delft')).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('ArrowRight')
    await expect(
      row('Delft').getByRole('cell', { name: 'Discharge', exact: true }),
    ).toBeFocused()
    await page.keyboard.press('Control+End')
    await expect(
      row('Utrecht').getByRole('cell', { name: '18.2', exact: true }),
    ).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(0)
    await page.keyboard.press('Space')
    await expect(row('Utrecht')).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Control+a')
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(4)
  })

  test('keeps keyboard navigation focus thin without an extra cell rectangle', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/table/UiTable/SortableSelectable')
    const row = component.getByRole('row', { name: /Alphen/ })
    const station = row.getByRole('cell', { name: 'Alphen', exact: true })
    const parameter = row.getByRole('cell', {
      name: 'Water level',
      exact: true,
    })
    const checkbox = row.getByRole('checkbox')
    const unfocusedBorder = await parameter.evaluate(
      (element) => getComputedStyle(element).borderBottomColor,
    )
    await station.click()
    await page.keyboard.press('ArrowRight')
    await expect(parameter).toBeFocused()
    await expect(parameter).toHaveCSS('outline-style', 'none')
    await expect(parameter).toHaveCSS('box-shadow', 'none')
    await expect(parameter).not.toHaveCSS(
      'border-bottom-color',
      unfocusedBorder,
    )
    await page.keyboard.press('ArrowLeft')
    await expect(station).toBeFocused()
    await expect(station).toHaveCSS('box-shadow', 'none')
    await page.keyboard.press('ArrowLeft')
    await expect(checkbox).toBeFocused()
    await expect(checkbox).toHaveCSS('outline-width', '1px')
    await expect(checkbox).toHaveCSS('outline-style', 'solid')
    await page.keyboard.press('ArrowRight')
    await expect(station).toBeFocused()
    await expect(row).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Shift+ArrowDown')
    const delft = component
      .getByRole('row', { name: /Delft/ })
      .getByRole('cell', { name: 'Delft', exact: true })
    await expect(delft).toBeFocused()
    await page.keyboard.press('Shift+ArrowDown')
    await page.keyboard.press('Shift+ArrowUp')
    await expect(delft).toBeFocused()
    await expect(delft).not.toHaveCSS('border-bottom-color', unfocusedBorder)
    await component.evaluate((element) =>
      element.style.setProperty('--ui-border-width', '2px'),
    )
    await page.keyboard.press('ArrowLeft')
    await expect(
      component.getByRole('row', { name: /Delft/ }).getByRole('checkbox'),
    ).toHaveCSS('outline-width', '2px')
  })

  test('uses row clicks for a single selection and checkboxes for additive selection', async ({
    mount,
  }) => {
    const component = await mount('ui/table/UiTable/SortableSelectable')
    await component.getByRole('cell', { name: 'Alphen', exact: true }).click()
    await component.getByRole('cell', { name: 'Delft', exact: true }).click()
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(1)
    await component
      .getByRole('checkbox', { name: 'Select row 3', exact: true })
      .check()
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(2)
    await component
      .getByRole('cell', { name: 'Utrecht', exact: true })
      .click({ modifiers: ['ControlOrMeta'] })
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(3)
  })

  test('navigates editors without hijacking caret movement or modifying values', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/table/UiTableEditing/default')
    await component
      .getByRole('button', { name: 'Edit value for Alphen' })
      .click()
    const alphen = component.getByRole('textbox', {
      name: 'Alphen value',
      exact: true,
    })
    const delft = component.getByRole('textbox', {
      name: 'Delft value',
      exact: true,
    })
    const gouda = component.getByRole('textbox', {
      name: 'Gouda value',
      exact: true,
    })
    await alphen.press('ArrowDown')
    await expect(delft).toBeFocused()
    await expect(alphen).toHaveValue('1.42')
    await delft.fill('25.5')
    await delft.press('ArrowLeft')
    await expect(delft).toBeFocused()
    expect(
      await delft.evaluate(
        (element: HTMLInputElement) => element.selectionStart,
      ),
    ).toBe(3)
    await delft.press('Enter')
    await expect(gouda).toBeFocused()
    await gouda.press('Shift+Enter')
    await expect(delft).toBeFocused()
    await page.keyboard.press('Shift+ArrowUp')
    await expect(alphen).toBeFocused()
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(2)
    await page.keyboard.press('Shift+ArrowDown')
    await expect(delft).toBeFocused()
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(1)
    await delft.press('Control+a')
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(1)
    await expect(delft).toHaveValue('25.5')
  })

  test('moves focus and range selection beyond rendered virtual rows', async ({
    mount,
  }) => {
    const component = await mount('ui/table/UiTable/VirtualizedSelection')
    const rows = component.locator('tbody tr[data-index]')
    await expect(rows.first()).toBeVisible()
    const lastRow = rows.last()
    const lastIndex = Number(await lastRow.getAttribute('data-index'))
    const current = component
      .locator(`tr[data-index="${lastIndex}"]`)
      .getByRole('checkbox')
    await current.focus()
    await current.press('Shift+ArrowDown')
    const next = component.locator(`tr[data-index="${lastIndex + 1}"]`)
    await expect(next.getByRole('checkbox')).toBeFocused()
    await expect(next.getByRole('checkbox')).toBeInViewport()
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(2)
    await next.getByRole('checkbox').press('Shift+ArrowUp')
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(1)
    await expect(
      component.locator(`tr[data-index="${lastIndex}"]`).getByRole('checkbox'),
    ).toBeFocused()
  })

  test('extends selection past rows that cannot be selected', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/table/UiTable/VirtualizedSelection')
    await component
      .getByRole('checkbox', { name: 'Select row 1', exact: true })
      .check()
    await page.keyboard.press('Shift+ArrowDown')
    await page.keyboard.press('Shift+ArrowDown')
    await expect(
      component.getByRole('checkbox', { name: 'Select row 3', exact: true }),
    ).toBeDisabled()
    await page.keyboard.press('Shift+ArrowDown')
    await expect(
      component.getByRole('checkbox', { name: 'Select row 4', exact: true }),
    ).toBeFocused()
    await expect(component.locator('tr[aria-selected="true"]')).toHaveCount(3)
    await expect(
      component.getByRole('checkbox', { name: 'Select row 3', exact: true }),
    ).not.toBeChecked()
  })

  test('keeps keyboard focus visible behind pinned columns when scrolling horizontally', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/table/UiTable/VirtualizedSelection')
    await component.locator('.ui-table-panel').evaluate((element) => {
      element.style.width = '300px'
    })
    async function expectVisibleCell(cell: Locator) {
      await expect(cell).toBeFocused()
      await expect(cell).toBeInViewport()
      // Scroll offsets round to whole pixels while cell bounds can be fractional.
      await expect
        .poll(() =>
          cell.evaluate((element) => {
            const viewport = element.closest('.ui-table__viewport')!
            const bounds = viewport.getBoundingClientRect()
            const header = viewport
              .querySelector('thead')!
              .getBoundingClientRect()
            const pinned = element
              .closest('tr')!
              .cells[1].getBoundingClientRect()
            const rect = element.getBoundingClientRect()
            return Math.max(
              pinned.right - rect.left,
              rect.right -
                bounds.left -
                viewport.clientLeft -
                viewport.clientWidth,
              header.bottom - rect.top,
              rect.bottom -
                bounds.top -
                viewport.clientTop -
                viewport.clientHeight,
            )
          }),
        )
        .toBeLessThan(1)
    }

    await component.evaluate(async () => {
      await document.fonts.ready
    })
    const firstRow = component.locator('tr[data-index="0"]')
    await firstRow.getByRole('cell', { name: 'Station 1', exact: true }).click()
    await page.keyboard.press('End')
    const value = firstRow.getByRole('cell', { name: '0', exact: true })
    await expectVisibleCell(value)
    expect(
      await component
        .locator('.ui-table__viewport')
        .evaluate((element) => element.scrollLeft),
    ).toBeGreaterThan(0)
    await page.keyboard.press('ArrowDown')
    const nextValue = component
      .locator('tr[data-index="1"]')
      .getByRole('cell', { name: '1', exact: true })
    await expectVisibleCell(nextValue)
  })

  for (const density of ['compact', 'touch']) {
    test(`keeps sticky selection cells joined at ${density} density`, async ({
      mount,
    }, testInfo) => {
      const component = await mount('ui/table/UiTable/VirtualizedSelection', {
        density,
        theme: 'dark',
      })
      await component.locator('.ui-table-panel').evaluate((element) => {
        element.style.width = '300px'
      })
      await component
        .getByRole('checkbox', { name: 'Select row 1', exact: true })
        .check()
      await component
        .getByRole('checkbox', { name: 'Select row 2', exact: true })
        .check()
      await component.locator('.ui-table__viewport').evaluate((element) => {
        element.scrollLeft = element.scrollWidth
      })
      const firstRow = component.locator('tr[data-index="0"]')
      await expect
        .poll(() =>
          firstRow.evaluate((element) => {
            const cells = Array.from(element.querySelectorAll('td'))
            return Math.abs(
              cells[0].getBoundingClientRect().right -
                cells[1].getBoundingClientRect().left,
            )
          }),
        )
        .toBeLessThan(0.5)
      expect(
        await firstRow
          .locator('td')
          .evaluateAll(
            (cells) =>
              new Set(
                cells.map((cell) => getComputedStyle(cell).backgroundColor),
              ).size,
          ),
      ).toBe(1)
      const nextRow = component.locator('tr[data-index="1"]')
      const first = await firstRow.boundingBox()
      const next = await nextRow.boundingBox()
      expect(first).not.toBeNull()
      expect(next).not.toBeNull()
      expect(Math.abs(next!.y - first!.y - first!.height)).toBeLessThan(0.5)
      await component.screenshot({
        path: testInfo.outputPath(`selection-${density}.png`),
      })
    })
  }

  test('stages value edits, validates input and saves deliberately', async ({
    mount,
  }, testInfo) => {
    const component = await mount('ui/table/UiTableEditing/default')
    await expect(component.getByRole('textbox')).toHaveCount(0)
    await component
      .getByRole('button', { name: 'Edit value for Alphen' })
      .click()
    const value = component.getByRole('textbox', {
      name: 'Alphen value',
      exact: true,
    })
    await expect(value).toBeFocused()
    await value.fill('invalid')
    await expect(value).toHaveAttribute('aria-invalid', 'true')
    await expect(component.getByRole('alert')).toHaveText('Enter a number')
    await expect(
      component.getByRole('button', { name: /^Save/ }),
    ).toBeDisabled()
    await value.fill('2.75')
    await expect(component.getByLabel('Unsaved change')).toBeVisible()
    await component.screenshot({
      path: testInfo.outputPath('table-draft-light.png'),
    })
    await component
      .getByRole('button', { name: 'Save changes', exact: true })
      .click()
    await expect(
      component.getByRole('button', { name: 'Edit value for Alphen' }),
    ).toContainText('2.75')
    await expect(component.getByRole('textbox')).toHaveCount(0)
    await expect(component.getByRole('status')).toHaveText('1 change saved.')
  })

  test('applies a draft to selected rows and discards it without changing saved values', async ({
    mount,
  }, testInfo) => {
    const component = await mount('ui/table/UiTableEditing/default', {
      theme: 'dark',
    })
    await component
      .getByRole('checkbox', { name: 'Select row 1', exact: true })
      .check()
    await component
      .getByRole('checkbox', { name: 'Select row 2', exact: true })
      .check()
    await component
      .getByRole('button', { name: 'Edit values', exact: true })
      .click()
    await component
      .getByRole('textbox', { name: 'Value for selected rows' })
      .fill('5.5')
    await component
      .getByRole('button', { name: 'Apply to 2 rows', exact: true })
      .click()
    await expect(
      component.getByRole('textbox', { name: 'Alphen value', exact: true }),
    ).toHaveValue('5.5')
    await expect(
      component.getByRole('textbox', { name: 'Delft value', exact: true }),
    ).toHaveValue('5.5')
    await expect(
      component.getByRole('button', { name: 'Save changes', exact: true }),
    ).toBeEnabled()
    await component.screenshot({
      path: testInfo.outputPath('table-draft-dark.png'),
    })
    await component
      .getByRole('button', { name: 'Discard', exact: true })
      .click()
    await expect(
      component.getByRole('button', { name: 'Edit value for Alphen' }),
    ).toContainText('1.42')
    await expect(
      component.getByRole('button', { name: 'Edit value for Delft' }),
    ).toContainText('24.7')
  })

  test('keeps editing and validation from resizing cells or stacking focus rectangles', async ({
    mount,
  }, testInfo) => {
    const component = await mount('ui/table/UiTableEditing/default')
    const table = component.getByRole('table', { name: 'Station observations' })
    const geometry = () =>
      table.evaluate((element) => {
        const bounds = element.getBoundingClientRect()
        return Array.from(element.querySelectorAll('th, td')).map((cell) => {
          const box = cell.getBoundingClientRect()
          return [box.x - bounds.x, box.y - bounds.y, box.width, box.height]
        })
      })
    await component.evaluate(async () => {
      await document.fonts.ready
    })
    const before = await geometry()
    await component
      .getByRole('button', { name: 'Edit value for Alphen' })
      .click()
    expect(await geometry()).toEqual(before)
    const input = component.getByRole('textbox', {
      name: 'Alphen value',
      exact: true,
    })
    await expect(input).toHaveCSS('border-top-width', '1px')
    await expect(input).toHaveCSS('outline-style', 'none')
    await expect(input.locator('..').locator('..')).toHaveCSS(
      'box-shadow',
      'none',
    )
    await input.fill('not a valid numeric value with a long error')
    expect(await geometry()).toEqual(before)
    await expect(component.getByRole('status')).toContainText(
      'Enter a valid number for each marked value',
    )
    const tableBounds = await table.boundingBox()
    const errorBounds = await component.getByRole('status').boundingBox()
    expect(errorBounds!.y).toBeGreaterThan(tableBounds!.y + tableBounds!.height)
    await input.press('ArrowDown')
    await expect(
      component.getByRole('textbox', { name: 'Delft value', exact: true }),
    ).toBeFocused()
    await component.screenshot({
      path: testInfo.outputPath('stable-editing-error.png'),
    })
  })

  test('keeps focus and row positions when scrolling away from a focused row', async ({
    mount,
  }) => {
    const component = await mount('ui/table/UiTable/VirtualizedSelection')
    const viewport = component.locator('.ui-table__viewport')
    const first = component.locator(
      'tr[data-index="0"] td[data-column-id="value"]',
    )
    await first.focus()
    const height = await viewport.evaluate((el) => el.scrollHeight)
    await viewport.evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    await expect
      .poll(() =>
        viewport.evaluate((el) => {
          const box = el.getBoundingClientRect()
          return document
            .elementFromPoint(box.left + 50, box.bottom - 12)
            ?.closest('tr[data-index]')
            ?.getAttribute('data-index')
        }),
      )
      .toBeTruthy()
    await expect(first).toBeFocused()
    await expect(first).not.toBeInViewport()
    expect(await viewport.evaluate((el) => el.scrollHeight)).toBe(height)
  })

  test('renders only the visible rows when virtualized', async ({ mount }) => {
    const component = await mount('ui/table/UiTable/Virtualized')
    const rows = component
      .getByRole('table', { name: 'Virtualized stations' })
      .locator('tbody > tr:not([aria-hidden="true"])')

    expect(await rows.count()).toBeGreaterThan(0)
    expect(await rows.count()).toBeLessThan(30)
  })

  test('remains keyboard-accessible after scrolling the initial row out of view', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/table/UiTable/Virtualized')
    await component.locator('.ui-table__viewport').evaluate((element) => {
      element.scrollTop = 5000
    })
    await expect
      .poll(async () =>
        Number(
          await component
            .locator('tbody tr[data-index]')
            .first()
            .getAttribute('data-index'),
        ),
      )
      .toBeGreaterThan(0)
    await expect(component.locator('tbody td[tabindex="0"]')).toHaveCount(1)
    await component
      .getByRole('button', { name: 'Latest value', exact: true })
      .focus()
    await page.keyboard.press('Tab')
    await expect(component.locator('tbody td:focus')).toHaveCount(1)
    await page.keyboard.press('ArrowDown')
    await expect(component.locator('tbody td:focus')).toHaveCount(1)
  })

  test('keeps the target row below the sticky header when jumping', async ({
    mount,
  }) => {
    const component = await mount('ui/table/UiTable/Virtualized')
    await component.getByRole('button', { name: 'Jump to station 500' }).click()
    const target = component.getByRole('cell', {
      name: 'Station 500',
      exact: true,
    })
    await expect(target).toBeVisible()
    await expect
      .poll(async () => {
        const rowBox = await target.boundingBox()
        const headerBox = await component.locator('thead').boundingBox()
        if (!rowBox || !headerBox) throw new Error('Table geometry unavailable')
        return rowBox.y - headerBox.y - headerBox.height
      })
      .toBeGreaterThanOrEqual(-1)
  })

  test('scrolls variable-height rows to the end and handles data shrinking', async ({
    mount,
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    const component = await mount('ui/table/UiTable/Virtualized', {
      multiline: true,
      density: 'touch',
    })
    const viewport = component.locator('.ui-table__viewport')
    const finalRow = component.getByRole('cell', {
      name: 'Station 1000',
      exact: true,
    })
    await expect(async () => {
      await viewport.evaluate((el) => {
        el.scrollTop = el.scrollHeight
      })
      await expect(finalRow).toBeVisible()
    }).toPass()
    await component.getByRole('button', { name: 'Keep first ten' }).click()
    await expect(
      component.getByRole('cell', { name: 'Station 10', exact: true }),
    ).toBeVisible()
    await expect(
      component.getByRole('cell', { name: 'Station 1000', exact: true }),
    ).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('uses the nearest density tokens for measured virtual rows', async ({
    mount,
  }) => {
    const component = await mount('ui/table/UiTable/Virtualized', {
      density: 'touch',
    })
    const firstCell = component.getByRole('cell', {
      name: 'Station 1',
      exact: true,
    })
    expect(await height(firstCell)).toBeGreaterThanOrEqual(44)
    await component.getByTestId('ui-frame').evaluate((el) => {
      el.setAttribute('data-density', 'compact')
    })
    await expect.poll(() => height(firstCell)).toBeLessThan(40)
  })
})

test.describe('density from the pointer', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('is 44px for a coarse pointer without data-density', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/button/UiButton/Variants')
    // Without data-density anywhere, only the pointer media query applies
    await page
      .locator('html')
      .evaluate((el) => el.removeAttribute('data-density'))
    await component
      .getByTestId('ui-frame')
      .evaluate((el) => el.removeAttribute('data-density'))
    expect(
      await page.evaluate(() => matchMedia('(pointer: coarse)').matches),
    ).toBe(true)
    expect(
      await height(component.getByRole('button', { name: 'Filled' })),
    ).toBe(44)
  })

  test('a chosen density beats the coarse pointer', async ({ mount, page }) => {
    const component = await mount('ui/button/UiButton/Variants')
    await page
      .locator('html')
      .evaluate((el) => el.setAttribute('data-density', 'compact'))
    await component
      .getByTestId('ui-frame')
      .evaluate((el) => el.removeAttribute('data-density'))
    expect(
      await height(component.getByRole('button', { name: 'Filled' })),
    ).toBe(32)
  })
})
