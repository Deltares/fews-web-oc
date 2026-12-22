import { test, expect, type Locator, type Page } from '@playwright/test'

// One density for src/components/ui, on <html> (#2417)

async function size(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Element has no bounding box')
  return box
}

function controls(component: Locator) {
  return {
    button: component.getByRole('button', { name: 'Save' }),
    iconButton: component.getByRole('button', { name: 'Refresh' }),
    select: component.getByRole('combobox', { name: 'Parameter' }),
    vuetifyButton: component.getByTestId('v-btn'),
  }
}

async function choose(component: Locator, setting: string) {
  await component
    .getByRole('group', { name: 'Density' })
    .getByRole('button', { name: setting, exact: true })
    .click()
  await expect(component.getByTestId('setting')).toHaveText(setting)
}

function htmlDensity(page: Page) {
  return page.locator('html')
}

test.describe('density', () => {
  test('is compact on a desktop with auto', async ({ mount, page }) => {
    const component = await mount('ui/density/Density/OnHtml')
    await choose(component, 'auto')
    await expect(component.getByTestId('density')).toHaveText('compact')
    await expect(htmlDensity(page)).toHaveAttribute('data-density', 'compact')
    const { button, select } = controls(component)
    expect((await size(button)).height).toBe(32)
    expect((await size(select)).height).toBe(32)
  })

  test('has compact, comfortable and touch sizes', async ({ mount, page }) => {
    const component = await mount('ui/density/Density/OnHtml')
    const { button, iconButton, select, vuetifyButton } = controls(component)
    const vuetifyHeight = (await size(vuetifyButton)).height

    await choose(component, 'compact')
    await expect(htmlDensity(page)).toHaveAttribute('data-density', 'compact')
    expect((await size(button)).height).toBe(32)
    expect((await size(select)).height).toBe(32)

    await choose(component, 'comfortable')
    await expect(htmlDensity(page)).toHaveAttribute(
      'data-density',
      'comfortable',
    )
    expect((await size(button)).height).toBe(40)
    expect((await size(select)).height).toBe(40)

    await choose(component, 'touch')
    await expect(htmlDensity(page)).toHaveAttribute('data-density', 'touch')
    expect((await size(button)).height).toBeGreaterThanOrEqual(44)
    expect((await size(select)).height).toBeGreaterThanOrEqual(44)
    // An icon-only button is a 44×44 target as well
    const icon = await size(iconButton)
    expect(icon.height).toBeGreaterThanOrEqual(44)
    expect(icon.width).toBeGreaterThanOrEqual(44)

    // Vuetify components keep their size
    expect((await size(vuetifyButton)).height).toBe(vuetifyHeight)
  })

  test('has 44px menu items for touch', async ({ mount, page }) => {
    const component = await mount('ui/density/Density/OnHtml')
    await choose(component, 'touch')
    await component.getByRole('button', { name: 'Actions' }).click()
    const item = page.getByRole('menuitem', { name: 'Refresh' })
    expect((await size(item)).height).toBeGreaterThanOrEqual(44)
  })

  test('has list, tree and menu items of --ui-item-height', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/density/Density/OnHtml')
    const list = component.getByRole('list', { name: 'Stations' })
    const rows = [
      // An interactive row (a button) and a static row with an icon
      list.getByRole('button', { name: 'Lobith' }),
      list.getByRole('listitem').filter({ hasText: 'Olst' }),
      component.getByRole('treeitem', { name: 'Rhine' }).locator('> *').first(),
    ]
    for (const [density, height] of [
      ['compact', 28],
      ['comfortable', 36],
      ['touch', 44],
    ] as const) {
      await choose(component, density)
      for (const row of rows) expect((await size(row)).height).toBe(height)
      await component.getByRole('button', { name: 'Actions' }).click()
      const item = page.getByRole('menuitem', { name: 'Refresh' })
      expect((await size(item)).height).toBe(height)
      await page.keyboard.press('Escape')
      await expect(item).toBeHidden()
    }
  })

  test('follows data-density on <html>', async ({ mount, page }) => {
    const component = await mount('ui/density/Density/OnHtml')
    const { button, select } = controls(component)
    await htmlDensity(page).evaluate((el) => (el.dataset.density = 'touch'))
    expect((await size(button)).height).toBe(44)
    expect((await size(select)).height).toBe(44)
    await htmlDensity(page).evaluate(
      (el) => (el.dataset.density = 'comfortable'),
    )
    expect((await size(button)).height).toBe(40)
    await htmlDensity(page).evaluate((el) => (el.dataset.density = 'compact'))
    expect((await size(select)).height).toBe(32)
  })
})

test.describe('density with a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('is touch with auto', async ({ mount, page }) => {
    const component = await mount('ui/density/Density/OnHtml')
    expect(
      await page.evaluate(() => matchMedia('(pointer: coarse)').matches),
    ).toBe(true)
    await choose(component, 'auto')
    await expect(component.getByTestId('density')).toHaveText('touch')
    await expect(htmlDensity(page)).toHaveAttribute('data-density', 'touch')
    const { button, select } = controls(component)
    expect((await size(button)).height).toBe(44)
    expect((await size(select)).height).toBe(44)
  })

  test('can still be made compact', async ({ mount, page }) => {
    const component = await mount('ui/density/Density/OnHtml')
    await choose(component, 'compact')
    await expect(htmlDensity(page)).toHaveAttribute('data-density', 'compact')
    expect((await size(controls(component).button)).height).toBe(32)
  })
})
