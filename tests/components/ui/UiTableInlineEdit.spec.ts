import { test, expect, type Locator } from '@playwright/test'
import { expectNoViolations } from '../axe'

const story = 'ui/table/UiTableInlineEdit/default'

function cell(component: Locator, time: string, column: string) {
  return component
    .getByRole('row')
    .filter({ hasText: time })
    .locator(`td[data-column-id="${column}"]`)
}

async function startEditing(component: Locator) {
  await component
    .getByRole('button', { name: 'Edit values', exact: true })
    .click()
}

test.describe('UiTable inline edit prototype', () => {
  test('renders no text inputs until an edit starts', async ({ mount }) => {
    const component = await mount(story)
    await startEditing(component)
    await expect(component.getByRole('textbox')).toHaveCount(0)
    await expect(cell(component, '06:00', 'value')).toBeFocused()
  })

  test('typing replaces a value, and Enter saves it and moves down', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    await startEditing(component)
    await page.keyboard.type('2')
    const input = component.getByRole('textbox', {
      name: 'Value at 2026-12-21 06:00',
    })
    await expect(input).toBeFocused()
    await expect(input).toHaveValue('2')
    await page.keyboard.type(',75')
    await page.keyboard.press('Enter')
    await expect(component.getByRole('textbox')).toHaveCount(0)
    await expect(cell(component, '07:00', 'value')).toBeFocused()
    await expect(cell(component, '06:00', 'value')).toHaveText('2.75')
    await expect(
      cell(component, '06:00', 'value').getByLabel('Unsaved change'),
    ).toBeVisible()
  })

  test('Enter or F2 opens the value, and Escape puts it back', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    await startEditing(component)
    await page.keyboard.press('F2')
    const input = component.getByRole('textbox', {
      name: 'Value at 2026-12-21 06:00',
    })
    await expect(input).toHaveValue('1.42')
    await page.keyboard.type('9')
    await page.keyboard.press('Escape')
    await expect(component.getByRole('textbox')).toHaveCount(0)
    await expect(cell(component, '06:00', 'value')).toBeFocused()
    await expect(cell(component, '06:00', 'value')).toHaveText('1.42')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(
      component.getByRole('textbox', { name: 'Value at 2026-12-21 07:00' }),
    ).toHaveValue('1.45')
  })

  test('keeps an invalid value open with an error until it is fixed', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    await startEditing(component)
    await page.keyboard.type('high')
    await page.keyboard.press('Enter')
    const input = component.getByRole('textbox', {
      name: 'Value at 2026-12-21 06:00',
    })
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(component.getByRole('alert')).toHaveText(
      'Enter a number, or leave it empty for a missing value.',
    )
    await expectNoViolations(page)
    await input.fill('')
    await expect(component.getByRole('alert')).toHaveCount(0)
    await page.keyboard.press('Enter')
    await expect(cell(component, '06:00', 'value')).toHaveText('–')
  })

  test('Tab moves along the row: value, flag, comment, next value', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    await startEditing(component)
    await page.keyboard.press('Enter')
    await page.keyboard.press('Tab')
    const flag = component.getByRole('combobox', {
      name: 'Flag at 2026-12-21 06:00',
    })
    await expect(flag).toBeFocused()
    await flag.selectOption('Doubtful')
    await page.keyboard.press('Escape')
    await expect(cell(component, '06:00', 'flag')).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.type('Gauge cleaned')
    await page.keyboard.press('Tab')
    await expect(cell(component, '07:00', 'value')).toBeFocused()
    await expect(cell(component, '06:00', 'comment')).toHaveText(
      'Gauge cleaned',
    )
  })

  test('double-click edits a comment', async ({ mount }) => {
    const component = await mount(story)
    await startEditing(component)
    await cell(component, '08:00', 'comment').locator('span').dblclick()
    await expect(
      component.getByRole('textbox', { name: 'Comment at 2026-12-21 08:00' }),
    ).toBeFocused()
  })

  test('an edit in a selected row applies to every selected row', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    await component
      .getByRole('checkbox', { name: 'Select row 2', exact: true })
      .check()
    await component
      .getByRole('checkbox', { name: 'Select row 3', exact: true })
      .check()
    await startEditing(component)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.type('3')
    await page.keyboard.press('Enter')
    await expect(cell(component, '07:00', 'value')).toHaveText('3.00')
    await expect(cell(component, '08:00', 'value')).toHaveText('3.00')
    await expect(cell(component, '06:00', 'value')).toHaveText('1.42')
    await expect(component.getByRole('status')).toHaveText(
      'Set the value of 2 selected rows.',
    )
  })

  test('discard keeps the saved values and save applies the draft', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    const editButton = component.getByRole('button', {
      name: 'Edit values',
      exact: true,
    })
    await startEditing(component)
    await page.keyboard.type('5')
    await page.keyboard.press('Enter')
    await component.getByRole('button', { name: 'Discard' }).click()
    await expect(editButton).toBeFocused()
    await expect(cell(component, '06:00', 'value')).toHaveText('1.42')

    await startEditing(component)
    await page.keyboard.type('5')
    await component.getByRole('button', { name: 'Save changes' }).click()
    await expect(component.getByRole('status')).toHaveText('1 row saved.')
    await expect(cell(component, '06:00', 'value')).toHaveText('5.00')
  })
})
