import { expect, test } from '@playwright/test'

test.describe('UiSelect', () => {
  test('supports multiple selection with removable chips, search and clear', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/select/UiSelect/MultiAndSearch')
    await expect(component.getByTestId('value')).toHaveText('waterlevel')

    await component.getByRole('combobox', { name: 'Parameters' }).click()
    const search = page.getByPlaceholder('Filter parameters...')
    await search.fill('wind')
    await page.getByRole('option', { name: 'Wind speed' }).click()
    await expect(component.getByTestId('value')).toHaveText('waterlevel,wind')

    await page.keyboard.press('Escape')
    await expect(
      component.getByRole('combobox', { name: 'Parameters' }),
    ).toContainText('Water level')
    await expect(
      component.getByRole('combobox', { name: 'Parameters' }),
    ).toContainText('Wind speed')

    await component.getByRole('button', { name: 'Clear parameters' }).click()
    await expect(component.getByTestId('value')).toHaveText('')
  })

  test('has a preferred width and shrinks in narrow containers', async ({
    mount,
  }) => {
    const component = await mount('ui/select/UiSelect/Widths')
    for (const [name, width] of [
      ['In a row', 192],
      ['Narrow', 100],
      ['In a narrow row', 100],
    ] as const) {
      const trigger = component.getByRole('combobox', { name, exact: true })
      await expect(trigger).toHaveCSS('width', `${width}px`)
    }
  })

  test('virtualizes large option lists', async ({ mount, page }) => {
    const component = await mount('ui/select/UiSelect/Virtualized')
    await component.getByRole('combobox', { name: 'Station' }).click()

    const renderedCount = await page.getByRole('option').count()
    expect(renderedCount).toBeGreaterThan(0)
    expect(renderedCount).toBeLessThan(40)

    await page.getByPlaceholder('Filter options…').fill('450')
    await page.getByRole('option', { name: 'Station 450' }).click()
    await expect(component.getByTestId('value')).toHaveText('station-450')
  })
})

test.describe('UiAutocomplete', () => {
  test('filters, selects, clears, manages multi chips and works with createAgent', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/select/UiSelect/Autocomplete')

    // Single autocomplete
    const single = component.getByRole('combobox', {
      name: 'Primary parameter',
    })
    await single.click()
    await single.fill('prec')
    await page.getByRole('option', { name: 'Precipitation' }).click()
    await expect(component.getByTestId('single-value')).toHaveText(
      'precipitation',
    )

    await component
      .getByRole('button', { name: 'Clear primary parameter' })
      .click()
    await expect(component.getByTestId('single-value')).toHaveText('')

    // Agent action
    await component.getByRole('button', { name: 'Select as agent' }).click()
    await expect(component.getByTestId('agent-result')).toHaveText('ok')
    await expect(component.getByTestId('single-value')).toHaveText('wind')

    // Multiple autocomplete with chips
    const multi = component.getByRole('combobox', {
      name: 'Additional parameters',
    })
    await multi.click()
    await multi.fill('water')
    await page.getByRole('option', { name: 'Water level' }).click()
    await expect(component.getByTestId('multi-value')).toHaveText(
      'discharge,waterlevel',
    )
    await page.keyboard.press('Escape')

    await component.getByRole('button', { name: 'Remove Discharge' }).click()
    await expect(component.getByTestId('multi-value')).toHaveText('waterlevel')
  })

  test('virtualizes large autocomplete lists', async ({ mount, page }) => {
    const component = await mount('ui/select/UiSelect/AutocompleteVirtualized')
    const input = component.getByRole('combobox', { name: 'Station search' })
    await input.click()

    const renderedCount = await page.getByRole('option').count()
    expect(renderedCount).toBeGreaterThan(0)
    expect(renderedCount).toBeLessThan(40)

    await input.fill('321')
    await page.getByRole('option', { name: 'Station 321' }).click()
    await expect(component.getByTestId('value')).toHaveText('station-321')
  })

  test('respects touch density minimum height', async ({ mount }) => {
    const touch = await mount('ui/select/UiSelect/Autocomplete', {
      density: 'touch',
      theme: 'dark',
    })
    const height = await touch
      .locator('[data-slot="combobox-control"]')
      .first()
      .evaluate((el) => el.getBoundingClientRect().height)
    expect(height).toBeGreaterThanOrEqual(44)
  })
})

test('searchable filter keeps earlier choices and returns focus on Escape', async ({
  mount,
  page,
}) => {
  await mount('ui/select/UiSelect/SearchableFilter')
  const trigger = page.getByRole('combobox', { name: 'Parameters' })
  await trigger.click()
  const options = page.getByRole('option')
  await expect(options.nth(1)).toHaveText('Wind speed')
  await options.nth(1).click()
  const search = page.getByPlaceholder('Filter options…')
  await search.fill('water')
  await expect(page.getByRole('option', { name: 'Wind speed' })).toBeHidden()
  await page.getByRole('option', { name: 'Water level' }).click()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await expect(page.locator('output')).toHaveText('wind, waterlevel')
})
