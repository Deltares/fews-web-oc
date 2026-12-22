import { test, expect, type Locator } from '@playwright/test'
import { expectNoViolations } from './axe'

// Time control and user settings migrated to the ui library (#2439)

test.describe('IntervalSelector', () => {
  test('selects an interval, also the selected one again', async ({
    mount,
  }) => {
    const component = await mount('time-control/TimeControl/Selector')
    const list = component.getByRole('list', { name: 'Period' })
    const lastDay = list.getByRole('button', { name: 'Last day' })

    await expect(component.getByTestId('interval')).toHaveText('default')
    await expect(
      list.getByRole('button', { name: /^Default/ }),
    ).toHaveAttribute('aria-current', 'true')

    await lastDay.click()
    await expect(component.getByTestId('interval')).toHaveText('Last day')
    await expect(lastDay).toHaveAttribute('aria-current', 'true')
    // The selected item shows the description of its period
    await expect(lastDay).toContainText('The selected period')

    await lastDay.click()
    await expect(component.getByTestId('selections')).toHaveText('2')
  })

  test('is one tab stop with the arrow keys between the items', async ({
    mount,
    page,
  }) => {
    const component = await mount('time-control/TimeControl/Selector')
    const list = component.getByRole('list', { name: 'Period' })
    await list.getByRole('button').first().focus()
    await page.keyboard.press('ArrowDown')
    await expect(list.getByRole('button', { name: 'Custom' })).toBeFocused()
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await expect(component.getByTestId('interval')).toHaveText('Last week')
  })
})

/** Right under the activator, with the ends aligned */
async function expectBelow(popover: Locator, activator: Locator) {
  await expect(async () => {
    const button = (await activator.boundingBox())!
    const box = (await popover.boundingBox())!
    expect(box.y - (button.y + button.height)).toBeCloseTo(4, 0)
    expect(box.x + box.width).toBeCloseTo(button.x + button.width, 0)
  }).toPass({ timeout: 5000 })
}

test.describe('TimeControlMenu', () => {
  test('opens a popover with the period, the picker and the time zone', async ({
    mount,
    page,
  }) => {
    const component = await mount('time-control/TimeControl/Menu')
    const activator = component.getByRole('button', { name: /^Time control/ })
    await activator.click()

    const popover = page.getByRole('dialog', { name: 'Time control' })
    await expect(popover).toBeVisible()
    await expect(popover.getByRole('list', { name: 'Period' })).toBeVisible()
    await expectBelow(popover, activator)

    // Months: a first and a second press pick a custom period
    await popover.getByRole('radio', { name: 'Months' }).click()
    const grid = popover.getByRole('grid', { name: 'Period' })
    const cells = grid.getByRole('button')
    await cells.nth(0).click()
    await cells.nth(2).click()
    await expect(
      popover.getByRole('button', { name: /^Custom/ }),
    ).toHaveAttribute('aria-current', 'true')

    // The time zone menu picks from the time zone setting
    await popover.getByRole('button', { name: /^Time zone:/ }).click()
    const menu = page.getByRole('menu')
    await expect(menu.getByRole('menuitemradio').first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(popover).toBeVisible()

    await expectNoViolations(page)

    await page.keyboard.press('Escape')
    await expect(popover).toBeHidden()
    await expect(activator).toBeFocused()
  })

  test('is a fullscreen dialog on phones', async ({ mount, page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    const component = await mount('time-control/TimeControl/Menu')
    await component.getByRole('button', { name: /^Time control/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Time control' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute('data-fullscreen', '')
    // Stacked: the picker is under the period list
    const list = await dialog
      .getByRole('list', { name: 'Period' })
      .boundingBox()
    const days = await dialog.getByRole('radio', { name: 'Days' }).boundingBox()
    expect(days!.y).toBeGreaterThan(list!.y + list!.height - 1)
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(dialog).toBeHidden()
  })
})

test.describe('User settings', () => {
  test('changes settings with toggles, a select and a switch', async ({
    mount,
    page,
  }) => {
    const component = await mount('user-settings/UserSettings/Rows')
    const values = component.getByTestId('values')
    await expect(values).toHaveText('auto,en,auto,true,false')

    await component.getByRole('button', { name: 'Light' }).click()
    await component.getByRole('button', { name: 'NL' }).click()
    await expect(values).toHaveText('light,nl,auto,true,false')
    await expect(
      component.getByRole('button', { name: 'Light' }),
    ).toHaveAttribute('aria-pressed', 'true')

    await component.getByRole('combobox', { name: 'Density' }).click()
    await page.getByRole('option', { name: 'Touch' }).click()
    await expect(values).toHaveText('light,nl,touch,true,false')

    await component.getByRole('switch', { name: 'Show location names' }).click()
    await component.getByRole('button', { name: 'Favorite: Density' }).click()
    await expect(values).toHaveText('light,nl,touch,false,true')
    await expect(
      component.getByRole('button', { name: 'Favorite: Density' }),
    ).toHaveAttribute('aria-pressed', 'true')
  })

  test('labels a select in the quick settings and shows option icons', async ({
    mount,
    page,
  }) => {
    const component = await mount('user-settings/UserSettings/QuickSelect')
    const values = component.getByTestId('values')
    const rows = component.locator(
      '[data-name="user-settings-one-of-multiple"]',
    )

    // The label is visible above the select, not only its accessible name
    await expect(
      rows.nth(0).getByText('Density', { exact: true }),
    ).toBeVisible()
    await expect(
      rows.nth(1).getByText('Language', { exact: true }),
    ).toBeVisible()

    // The selected option's icon is shown in the trigger
    const density = component.getByRole('combobox', { name: 'Density' })
    await expect(
      density.locator('[data-slot="select-value-icon"] .mdi-devices'),
    ).toBeVisible()
    await density.click()
    const touch = page.getByRole('option', { name: 'Touch' })
    await expect(touch.locator('.mdi-gesture-tap')).toBeVisible()
    await touch.click()
    await expect(values).toHaveText('touch,en')
    await expect(density.locator('.mdi-gesture-tap')).toBeVisible()

    // A short badge in place of an icon, not part of the option's name
    await component.getByRole('combobox', { name: 'Language' }).click()
    const german = page.getByRole('option', { name: 'German', exact: true })
    await expect(german).toContainText('DE')
    await german.click()
    await expect(values).toHaveText('touch,de')
  })

  test('opens all settings from the menu', async ({ mount, page }) => {
    const component = await mount('user-settings/UserSettings/Menu')
    const activator = component.getByRole('button', { name: 'User Settings' })
    await activator.click()
    const popover = page.getByRole('dialog', { name: 'Settings' })
    await expect(popover).toBeVisible()
    await expectNoViolations(page)

    await popover.getByRole('button', { name: /All settings/ }).click()
    await expect(page.locator('[data-name="ui-popover"]')).toBeHidden()
    const dialog = page.locator('[data-name="ui-dialog"]')
    await expect(dialog).toBeVisible()
    await expect(
      dialog.getByRole('region', { name: 'UI' }).getByRole('combobox', {
        name: 'Theme',
        exact: true,
      }),
    ).toBeVisible()
    await expect(
      dialog.getByRole('combobox', { name: 'Density' }),
    ).toBeVisible()
    await expectNoViolations(page)

    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(dialog).toBeHidden()
  })

  test('the settings dialog content has no axe violations', async ({
    mount,
    page,
  }) => {
    for (const theme of ['light', 'dark']) {
      await mount('user-settings/UserSettings/Settings', { theme })
      await expect(page.getByRole('region', { name: 'Map' })).toBeVisible()
      await expectNoViolations(page)
    }
  })
})

test.describe('matrix stories', () => {
  for (const story of [
    'time-control/TimeControl',
    'user-settings/UserSettings',
  ]) {
    test(`${story}: light/dark × compact/touch without axe violations`, async ({
      mount,
      page,
    }) => {
      await mount(`${story}/Matrix`)
      await expect(page.getByTestId('ui-matrix')).toBeVisible()
      await expectNoViolations(page, '[data-testid="ui-matrix"]')
    })
  }
})
