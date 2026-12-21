import { test, expect, type Locator, type Page } from '@playwright/test'

// One density for src/components/ui, on <html> (#2417)

async function size(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Element has no bounding box')
  return box
}

// Waits for transitions, such as a dialog scaling in
async function expectHeight(locator: Locator, height: number) {
  await expect.poll(async () => (await size(locator)).height).toBe(height)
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

test.describe('density of the search dialog', () => {
  const sizes = [
    // density, input, row
    ['compact', 32, 40],
    ['comfortable', 40, 48],
    ['touch', 44, 56],
  ] as const

  for (const [density, inputHeight, rowHeight] of sizes) {
    test(`has a ${inputHeight}px input and ${rowHeight}px rows in ${density}`, async ({
      mount,
      page,
    }) => {
      await mount('dialog/SearchDialog/ManyLocations', {
        density,
        routes: true,
      })
      await expect(htmlDensity(page)).toHaveAttribute('data-density', density)
      const input = page.getByRole('combobox', {
        name: 'Search locations and routes',
      })
      await expectHeight(input, inputHeight)

      const list = page.locator('.search-dialog__virtual-scroll')
      // A route has two lines, a title and its path; a location one
      const route = list.locator(
        '[data-search-item-id="topology:default:node-1"]',
      )
      const location = list.locator('[data-search-item-id="station-0"]')
      await expect(route).toContainText('Overview 1')
      await expectHeight(route, rowHeight)
      await expectHeight(location, rowHeight)
      // The path fits in the row
      const path = route.locator('.search-dialog__route-path')
      const pathBox = await size(path)
      const routeBox = await size(route)
      expect(pathBox.y + pathBox.height).toBeLessThanOrEqual(
        routeBox.y + routeBox.height,
      )
    })
  }

  test('gives the virtual list the row height of the density', async ({
    mount,
    page,
  }) => {
    await mount('dialog/SearchDialog/ManyLocations', { density: 'compact' })
    const list = page.locator('.search-dialog__virtual-scroll')
    const input = page.getByRole('combobox', {
      name: 'Search locations and routes',
    })
    // A group row and 20,000 locations, all as high as estimated
    const rows = 20_001
    for (const [density, rowHeight] of [
      ['compact', 40],
      ['touch', 56],
      ['comfortable', 48],
    ] as const) {
      await htmlDensity(page).evaluate(
        (el, name) => (el.dataset.density = name),
        density,
      )
      // Within a row: ui-sdk's virtualizer measures rows with
      // getBoundingClientRect, so a row measured while the dialog scales in
      // is a bit smaller. A wrong estimate is off by thousands of pixels.
      await expect
        .poll(async () =>
          Math.abs(
            (await list.evaluate((el) => el.scrollHeight)) - rows * rowHeight,
          ),
        )
        .toBeLessThan(rowHeight)
      // Rows far down the list are where the virtual list puts them
      await input.press('End')
      await list.evaluate((el) => (el.scrollTop = el.scrollHeight))
      const last = list.locator('[data-search-item-id="station-19999"]')
      await expect(last).toBeVisible()
      await expectHeight(last, rowHeight)
      await list.evaluate((el) => (el.scrollTop = 0))
    }
  })
})

test.describe('density of the date time slider', () => {
  for (const [density, buttonSize] of [
    ['compact', 32],
    ['comfortable', 40],
    ['touch', 44],
  ] as const) {
    test(`has ${buttonSize}px buttons in ${density}`, async ({
      mount,
      page,
    }) => {
      const component = await mount('general/DateTimeSlider/Wide')
      await htmlDensity(page).evaluate(
        (el, name) => (el.dataset.density = name),
        density,
      )
      const actions = component.locator('.datetime-slider__actions')
      const track = component.locator('.slider-container')
      for (const name of [
        'Follow current time',
        'Playback speed',
        'Previous time step',
        'Play',
        'Next time step',
      ]) {
        const button = component.getByRole('button', { name, exact: true })
        await expectHeight(button, buttonSize)
        expect((await size(button)).width).toBe(buttonSize)
        // Below the track, inside the slider
        const box = await size(button)
        const trackBox = await size(track)
        const actionsBox = await size(actions)
        expect(box.y).toBeGreaterThanOrEqual(trackBox.y + trackBox.height)
        expect(box.y + box.height).toBeLessThanOrEqual(
          actionsBox.y + actionsBox.height,
        )
      }
    })
  }
})
