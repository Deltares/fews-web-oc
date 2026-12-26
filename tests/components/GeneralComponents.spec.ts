import { test, expect } from '@playwright/test'
import { analyze, formatViolations } from './axe'

// General components migrated from Vuetify to the ui library (#2432)

test.describe('GroupSelect', () => {
  test('checks items by row, by checkbox and by group', async ({ mount }) => {
    const component = await mount('general/GroupSelect/Multiple')
    const selected = component.getByTestId('selected')
    const tree = component.getByRole('tree')
    await expect(selected).toHaveText('h1')

    await tree.getByRole('treeitem', { name: 'Water level' }).click()
    const forecast = tree.getByRole('treeitem', { name: 'Forecast' })
    await expect(forecast).toBeVisible()

    // A press on the row toggles it once
    await forecast.click()
    await expect(selected).toHaveText('h1,h2')
    await forecast.click()
    await expect(selected).toHaveText('h1')

    // So does a press on its checkbox
    const checkbox = forecast.locator('[data-slot="tree-checkbox"]')
    await checkbox.click()
    await expect(selected).toHaveText('h1,h2')
    await checkbox.click()
    await expect(selected).toHaveText('h1')

    // Space on the focused item checks it
    await forecast.focus()
    await forecast.press('Space')
    await expect(selected).toHaveText('h1,h2')

    await component.getByRole('button', { name: 'Clear selection' }).click()
    await expect(selected).toHaveText('')
  })

  test('selects one item, not a group', async ({ mount }) => {
    const component = await mount('general/GroupSelect/Single')
    const selected = component.getByTestId('selected')
    const tree = component.getByRole('tree')

    await tree.getByRole('treeitem', { name: 'Discharge' }).click()
    await expect(selected).toHaveText('')
    await tree.getByRole('treeitem', { name: 'Observed' }).last().click()
    await expect(selected).toHaveText('q1')
  })
})

test.describe('SelectCard', () => {
  test('selects several objects', async ({ mount }) => {
    const component = await mount('general/SelectCard/Multiple')
    const selected = component.getByTestId('selected')
    await expect(selected).toHaveText('mean')
    await component.getByRole('option', { name: 'Maximum' }).click()
    await expect(selected).toHaveText('mean,max')
    await component.getByRole('option', { name: 'Mean' }).click()
    await expect(selected).toHaveText('max')
    await component.getByRole('button', { name: 'Clear selection' }).click()
    await expect(selected).toHaveText('')
  })

  test('selects one value and deselects it', async ({ mount }) => {
    const component = await mount('general/SelectCard/Single')
    const selected = component.getByTestId('selected')
    await expect(
      component.getByRole('option', { name: 'min' }),
    ).toHaveAttribute('aria-selected', 'true')
    await component.getByRole('option', { name: 'max' }).click()
    await expect(selected).toHaveText('max')
    await component.getByRole('option', { name: 'max' }).click()
    await expect(selected).toHaveText('')
  })
})

test.describe('TreeMenu', () => {
  test('expands the active item and shows threshold counts', async ({
    mount,
  }) => {
    const component = await mount('general/TreeMenu/Tree')
    const tree = component.locator('[data-test-id="topology-tree"]')
    const active = tree.getByRole('link', { name: 'Water levels' })
    await expect(active).toHaveClass(/active/)
    await expect(tree.getByText(/with crossings$/)).toHaveText([
      '12 locations with crossings',
      '4 locations with crossings',
    ])

    const meteo = tree.getByRole('button', { name: 'Meteorology' })
    await expect(meteo).toHaveAttribute('aria-expanded', 'false')
    await meteo.click()
    await expect(meteo).toHaveAttribute('aria-expanded', 'true')
    await expect(tree.getByRole('link', { name: 'Rainfall' })).toBeVisible()
  })

  test('moves between rows with the arrow keys', async ({ mount, page }) => {
    const component = await mount('general/TreeMenu/Tree')
    const tree = component.locator('[data-test-id="topology-tree"]')
    await tree.getByRole('button', { name: /Rivers/ }).focus()
    await page.keyboard.press('ArrowDown')
    await expect(tree.getByRole('link', { name: 'Water levels' })).toBeFocused()
    await page.keyboard.press('End')
    await expect(tree.getByRole('link', { name: 'Manual' })).toBeFocused()
  })
})

test.describe('LeafNodeButtons', () => {
  test('opens the leaf nodes and selects one', async ({ mount, page }) => {
    const component = await mount('general/TreeMenu/LeafNodes')
    const button = component.getByRole('button', { name: 'Leaf node' })
    await expect(button).toHaveAccessibleName('Leaf node: Regional NWP')
    await button.click()
    const active = page.getByRole('link', { name: 'Regional NWP', exact: true })
    await expect(active).toHaveClass(/active/)
    await page.getByRole('link').filter({ hasText: 'Regional NWP 4x4' }).click()
    await expect(component.getByTestId('active')).toHaveText('nwp4')
    await expect(button).toHaveAccessibleName('Leaf node: Regional NWP 4x4')
    await expect(active).toBeHidden()
  })

  test('opens fullscreen on phones', async ({ mount, page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const component = await mount('general/TreeMenu/LeafNodes')
    await component.getByRole('button', { name: 'Leaf node' }).click()
    const dialog = page.getByRole('dialog', { name: 'Regional NWP' })
    await expect(dialog).toHaveAttribute('data-fullscreen')
    await dialog.getByRole('link', { name: 'Regional NWP 4x4' }).click()
    await expect(dialog).toBeHidden()
  })
})

for (const story of [
  'general/GroupSelect',
  'general/SelectCard',
  'general/TreeMenu',
]) {
  test(`${story}: light/dark × compact/touch without axe violations`, async ({
    mount,
    page,
  }) => {
    await mount(`${story}/Matrix`)
    const violations = await analyze(page, '[data-testid="ui-matrix"]')
    expect(violations, formatViolations(violations)).toEqual([])
  })
}
