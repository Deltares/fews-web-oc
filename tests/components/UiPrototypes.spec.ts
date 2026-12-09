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
  test('sorts rows and selects a row', async ({ mount }) => {
    const component = await mount('ui/table/UiTable/SortableSelectable')
    const table = component.getByRole('table', { name: 'Stations' })
    const rows = table.locator('tbody > tr:not([aria-hidden="true"])')

    await component.getByRole('button', { name: 'Sort by name' }).click()
    await component.getByRole('button', { name: 'Sort by name' }).click()
    await expect(rows.first()).toContainText('Utrecht')

    const delftRow = table.getByRole('row', { name: /Delft/ })
    await delftRow.click()
    await expect(delftRow).toHaveAttribute('aria-selected', 'true')
  })

  test('renders only the visible rows when virtualized', async ({ mount }) => {
    const component = await mount('ui/table/UiTable/Virtualized')
    const rows = component
      .getByRole('table', { name: 'Virtualized stations' })
      .locator('tbody > tr:not([aria-hidden="true"])')

    expect(await rows.count()).toBeGreaterThan(0)
    expect(await rows.count()).toBeLessThan(30)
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
