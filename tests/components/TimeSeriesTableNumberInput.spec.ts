import { test, expect, type Locator, type Page } from '@playwright/test'

// What is typed for a value in the time series table, from the field to
// what is sent to be saved. Text that is not a number with a point for
// decimals is not saved: nothing is made of "12,5". The story takes what is
// saved, as the web service of a display.

const story = 'table/TimeSeriesTableToCheck/ToCheck'
const hour = 3_600_000
const start = Date.UTC(2025, 2, 1)
const timeOf = (row: number) => start + row * hour
const notNumber = 'Not a number. Use a point for decimals, such as 12.5'

function cellAt(component: Locator, time: number, series: string) {
  return component
    .locator(`tbody tr[data-row-id="${new Date(time).toISOString()}"]`)
    .locator(`td[data-column-id="${series}"]`)
}
const valueField = (cell: Locator) =>
  cell.locator('input[aria-label^="Value for"]')
const header = (component: Locator, series: string) =>
  component.locator(`thead th[data-column-id="${series}"]`)
const save = (component: Locator, series: string) =>
  header(component, series).getByRole('button', { name: 'Save', exact: true })
const saveAll = (component: Locator) =>
  component.getByRole('button', { name: 'Save all changes' })

async function mountEditing(
  mount: (story: string, props?: object) => Promise<Locator>,
) {
  const component = await mount(story)
  await expect(component.getByTestId('jump-to-t0')).toBeVisible()
  await component.getByRole('button', { name: 'Edit data' }).click()
  const view = component.locator('.ui-table__viewport')
  await view.dispatchEvent('pointerdown')
  await view.evaluate((element) => (element.scrollTop = 0))
  await expect(component.locator('tbody tr[data-index="0"]')).toBeVisible()
  return component
}

/** The values the story got to save for a series, one list for each save */
async function sentValues(page: Page, series: string) {
  const text = await page.getByTestId('saved-data').textContent()
  const saves = JSON.parse(text ?? '[]') as Record<
    string,
    { value: string }[]
  >[]
  return saves.map((changes) =>
    (changes[series] ?? []).map(({ value }) => value),
  )
}

test.describe('a value that is typed and is no number', () => {
  for (const text of ['12,5', '1.000,5', '12abc', '1 000', '-', '1e', '0x10']) {
    test(`"${text}" is not saved, stays in the field and says why`, async ({
      mount,
      page,
    }) => {
      const component = await mountEditing(mount)
      const value = valueField(cellAt(component, timeOf(1), 'level'))

      await value.fill(text)
      await value.blur()

      await expect(value).toHaveValue(text)
      await expect(value).toHaveAttribute('aria-invalid', 'true')
      await expect(value).toHaveAccessibleDescription(notNumber)
      await expect(
        header(component, 'level').getByTestId('values-not-number'),
      ).toHaveText('1 value is not a number')
      await expect(save(component, 'level')).toBeDisabled()
      await expect(saveAll(component)).toBeDisabled()
      await expect(component.getByTestId('values-not-number-total')).toHaveText(
        '1 value is not a number',
      )
      // Also not with the keyboard
      await value.focus()
      await page.keyboard.press('ControlOrMeta+Enter')
      expect(await sentValues(page, 'level')).toEqual([])

      // Corrected: it is saved as it is typed
      await value.fill('12.5')
      await expect(value).not.toHaveAttribute('aria-invalid', 'true')
      await expect(
        header(component, 'level').getByTestId('values-not-number'),
      ).toHaveCount(0)
      await page.keyboard.press('ControlOrMeta+Enter')
      await expect.poll(() => sentValues(page, 'level')).toEqual([['12.5']])
    })
  }

  test('is not saved when it is pasted either', async ({ mount, page }) => {
    const component = await mountEditing(mount)
    const value = valueField(cellAt(component, timeOf(1), 'level'))

    await value.fill('')
    // As a paste: the text comes at once, not key by key
    await page.keyboard.insertText('1.000,5')

    await expect(value).toHaveValue('1.000,5')
    await expect(value).toHaveAttribute('aria-invalid', 'true')
    await expect(save(component, 'level')).toBeDisabled()
  })

  test('keeps Save all off, and leaves the Save of another series on', async ({
    mount,
    page,
  }) => {
    const component = await mountEditing(mount)
    await valueField(cellAt(component, timeOf(1), 'rain')).fill('0.8')
    await valueField(cellAt(component, timeOf(2), 'level')).fill('12,5')
    await valueField(cellAt(component, timeOf(3), 'level')).fill('abc')

    await expect(
      header(component, 'level').getByTestId('values-not-number'),
    ).toHaveText('2 values are not numbers')
    await expect(saveAll(component)).toBeDisabled()
    await expect(save(component, 'level')).toBeDisabled()

    await save(component, 'rain').click()
    await expect.poll(() => sentValues(page, 'rain')).toEqual([['0.8']])
    expect(await sentValues(page, 'level')).toEqual([[]])
    // What was typed for the other series is still there to correct
    await expect(valueField(cellAt(component, timeOf(2), 'level'))).toHaveValue(
      '12,5',
    )
  })
})

test.describe('a value that is typed and is a number', () => {
  for (const [text, sent] of [
    ['12.5', '12.5'],
    ['-0.75', '-0.75'],
    ['1e3', '1000'],
    ['  7.25 ', '7.25'],
    ['.5', '0.5'],
  ]) {
    test(`"${text}" is saved as ${sent}`, async ({ mount, page }) => {
      const component = await mountEditing(mount)
      const value = valueField(cellAt(component, timeOf(1), 'level'))

      await value.fill(text)

      await expect(value).toHaveValue(text)
      await expect(value).not.toHaveAttribute('aria-invalid', 'true')
      await save(component, 'level').click()
      await expect.poll(() => sentValues(page, 'level')).toEqual([[sent]])
    })
  }

  test('an empty field is still a missing value', async ({ mount, page }) => {
    const component = await mountEditing(mount)
    const value = valueField(cellAt(component, timeOf(1), 'level'))

    await value.fill('')

    await expect(value).not.toHaveAttribute('aria-invalid', 'true')
    await save(component, 'level').click()
    await expect.poll(() => sentValues(page, 'level')).toEqual([['']])
  })
})
