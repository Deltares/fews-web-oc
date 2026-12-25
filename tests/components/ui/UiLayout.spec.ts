import { test, expect } from '@playwright/test'

// Layout and containers of the ui-sdk.dev + Tailwind component library
// (#2426)

test.describe('UiLayout', () => {
  test('app shell: header, nav, main and footer landmarks', async ({
    mount,
  }) => {
    const component = await mount('ui/layout/UiLayout/AppShell')
    await expect(component.getByRole('banner')).toContainText('Delft-FEWS')
    await expect(
      component.getByRole('navigation', { name: 'Main' }),
    ).toBeVisible()
    await expect(component.getByRole('main')).toContainText('Content')
    await expect(component.getByRole('contentinfo')).toContainText('Deltares')

    // The main content fills what the drawer leaves
    const drawer = component.getByTestId('drawer')
    const main = component.getByTestId('main')
    const drawerBox = await drawer.boundingBox()
    const mainBox = await main.boundingBox()
    expect(drawerBox?.width).toBeCloseTo(220, 0)
    expect(mainBox!.x).toBeCloseTo(drawerBox!.x + drawerBox!.width, 0)
  })

  for (const [density, height] of [
    ['compact', 40],
    ['comfortable', 48],
    ['touch', 56],
  ] as const) {
    test(`toolbar is ${height}px high at ${density} density`, async ({
      mount,
    }) => {
      const component = await mount('ui/layout/UiLayout/AppShell', {
        density,
      })
      const box = await component.getByRole('banner').boundingBox()
      // The border below it is inside that height
      expect(box?.height).toBeCloseTo(height, 0)
    })
  }

  test('grid: 12 columns that stack on small screens', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 600 })
    const component = await mount('ui/layout/UiLayout/Grid')
    const cells = component.getByTestId('grid').locator('> div')
    const first = await cells.nth(0).boundingBox()
    const second = await cells.nth(1).boundingBox()
    expect(second!.y).toBeCloseTo(first!.y, 0)

    await page.setViewportSize({ width: 500, height: 600 })
    const stacked = await cells.nth(1).boundingBox()
    expect(stacked!.y).toBeGreaterThan(first!.y + first!.height)
  })
})

test.describe('UiNavigationDrawer', () => {
  test('permanent: closes to no width and is inert', async ({ mount }) => {
    const component = await mount('ui/drawer/UiNavigationDrawer/Permanent')
    const drawer = component.getByTestId('drawer')
    await expect(drawer).toHaveCSS('width', '200px')
    await expect(component.getByRole('complementary')).toBeVisible()

    await component.getByTestId('toggle').click()
    await expect(drawer).toHaveCSS('width', '0px')
    await expect(drawer).toHaveAttribute('inert', '')
    await expect(component.getByRole('button', { name: 'Map' })).toBeHidden()

    await component.getByTestId('toggle').click()
    await expect(drawer).toHaveCSS('width', '200px')
    await expect(component.getByRole('button', { name: 'Map' })).toBeVisible()
  })

  test('permanent: at the end, the main content comes first', async ({
    mount,
  }) => {
    const component = await mount('ui/drawer/UiNavigationDrawer/Permanent', {
      location: 'end',
    } as never)
    const drawerBox = await component.getByTestId('drawer').boundingBox()
    const mainBox = await component.getByTestId('main').boundingBox()
    expect(drawerBox!.x).toBeGreaterThan(mainBox!.x)
  })

  test('rail: expands over the content on hover and focus', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/drawer/UiNavigationDrawer/Rail')
    const drawer = component.getByTestId('drawer')
    const nav = component.getByRole('navigation', { name: 'Main' })
    const main = component.getByTestId('main')
    await expect(drawer).toHaveCSS('width', '48px')
    await expect(nav).toHaveCSS('width', '48px')
    await expect(component.getByTestId('rail-state')).toHaveText('true')
    // The icons alone still name the items
    await expect(component.getByRole('button', { name: 'Map' })).toBeVisible()

    await nav.hover()
    await expect(nav).toHaveCSS('width', '200px')
    await expect(component.getByTestId('rail-state')).toHaveText('false')
    // It lies over the content: the space it takes doesn't change
    await expect(drawer).toHaveCSS('width', '48px')
    const mainX = (await main.boundingBox())!.x

    await page.mouse.move(mainX + 200, 200)
    await expect(nav).toHaveCSS('width', '48px')

    await component.getByRole('button', { name: 'Map' }).focus()
    await expect(nav).toHaveCSS('width', '200px')
    // The list is one tab stop: Tab leaves the drawer
    await page.keyboard.press('Tab')
    await expect(component.getByTestId('toggle')).toBeFocused()
    await expect(nav).toHaveCSS('width', '48px')
  })

  test('rail: a mouse click does not keep it open', async ({ mount, page }) => {
    const component = await mount('ui/drawer/UiNavigationDrawer/Rail')
    const nav = component.getByRole('navigation', { name: 'Main' })
    await component.getByRole('button', { name: 'Map' }).click()
    await expect(nav).toHaveCSS('width', '200px')
    const main = (await component.getByTestId('main').boundingBox())!
    await page.mouse.move(main.x + 200, main.y + 100)
    await expect(nav).toHaveCSS('width', '48px')
  })

  test('temporary: a modal drawer that closes with Escape', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/drawer/UiNavigationDrawer/Temporary')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // It takes no space in the layout
    const mainBox = await component.getByTestId('main').boundingBox()
    const frameBox = await component.boundingBox()
    expect(mainBox!.x).toBeLessThan(frameBox!.x + 20)

    const toggle = component.getByTestId('toggle')
    await toggle.click()
    const dialog = page.getByRole('dialog', { name: 'Main' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('navigation', { name: 'Main' })).toBeVisible()
    await expect(dialog).toHaveCSS('width', '240px')

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(toggle).toBeFocused()
    await expect(component.getByTestId('closed')).toHaveText('1')
  })
})

test.describe('UiToolbar', () => {
  test('colours follow the theme', async ({ mount }) => {
    const component = await mount('ui/toolbar/UiToolbar/Toolbars', {
      theme: 'dark',
    })
    const light = component.getByTestId('toolbar-surface-light')
    const surface = component.getByTestId('toolbar-surface')
    // --ui-surface-light: the text colour mixed into the surface
    await expect(light).toHaveCSS(
      'background-color',
      'color(srgb 0.26 0.26 0.26)',
    )
    await expect(surface).toHaveCSS('background-color', 'rgb(33, 33, 33)')
    await expect(component.getByTestId('toolbar-transparent')).toHaveCSS(
      'background-color',
      'rgba(0, 0, 0, 0)',
    )
  })

  test('items: one tab stop and arrow keys between them', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/toolbar/UiToolbar/Items')
    const toolbar = component.getByRole('toolbar', { name: 'Display tools' })
    await expect(toolbar).toBeVisible()
    const download = toolbar.getByRole('button', { name: 'Download' })
    const print = toolbar.getByRole('button', { name: 'Print' })
    const chart = toolbar.getByRole('button', { name: 'Chart' })
    const table = toolbar.getByRole('button', { name: 'Table' })
    const refresh = toolbar.getByRole('button', { name: 'Refresh' })

    await download.focus()
    await page.keyboard.press('ArrowRight')
    // Disabled buttons stay focusable by default, so they can be found
    await expect(print).toBeFocused()
    await expect(print).toHaveAttribute('aria-disabled', 'true')
    await page.keyboard.press('ArrowRight')
    await expect(chart).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(table).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(component.getByTestId('view')).toHaveText('table')
    await page.keyboard.press('End')
    await expect(refresh).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(component.getByTestId('clicked')).toHaveText('refresh')
    await page.keyboard.press('Home')
    await expect(download).toBeFocused()

    // Tab leaves the toolbar; Shift+Tab comes back to the last focused one
    await page.keyboard.press('Tab')
    await expect(toolbar.locator(':focus')).toHaveCount(0)
    await page.keyboard.press('Shift+Tab')
    await expect(download).toBeFocused()
  })

  test('vertical items: up and down arrows', async ({ mount, page }) => {
    const component = await mount('ui/toolbar/UiToolbar/Vertical')
    const toolbar = component.getByRole('toolbar', { name: 'Tools' })
    await expect(toolbar).toHaveAttribute('aria-orientation', 'vertical')
    await toolbar.getByRole('button', { name: 'Filter' }).focus()
    await page.keyboard.press('ArrowDown')
    await expect(toolbar.getByRole('button', { name: 'Sort' })).toBeFocused()
    const filter = await toolbar
      .getByRole('button', { name: 'Filter' })
      .boundingBox()
    const sort = await toolbar
      .getByRole('button', { name: 'Sort' })
      .boundingBox()
    expect(sort!.y).toBeGreaterThan(filter!.y)
  })

  test('separators are a vertical line in a horizontal toolbar', async ({
    mount,
  }) => {
    const component = await mount('ui/toolbar/UiToolbar/Items')
    const line = await component
      .locator('[data-name="ui-toolbar-separator"]')
      .first()
      .boundingBox()
    expect(line!.width).toBeGreaterThan(0)
    expect(line!.height).toBeGreaterThan(line!.width)
  })

  test('separators are a horizontal line in a vertical toolbar', async ({
    mount,
  }) => {
    const component = await mount('ui/toolbar/UiToolbar/Vertical')
    const line = await component
      .locator('[data-name="ui-toolbar-separator"]')
      .boundingBox()
    expect(line!.height).toBeGreaterThan(0)
    expect(line!.width).toBeGreaterThan(line!.height)
  })
})

test.describe('UiTabs', () => {
  test('arrow keys select tabs and show their panel', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/tabs/UiTabs/Tabs')
    const list = component.getByRole('tablist', { name: 'Analysis' })
    const functions = list.getByRole('tab', { name: 'Functions' })
    const workflows = list.getByRole('tab', { name: 'Workflows' })
    const archive = list.getByRole('tab', { name: 'Archive' })
    await expect(functions).toHaveAttribute('aria-selected', 'true')
    const panel = component.getByRole('tabpanel')
    await expect(panel).toHaveText('Functions panel')
    await expect(functions).toHaveAttribute(
      'aria-controls',
      (await panel.getAttribute('id'))!,
    )

    await functions.focus()
    await page.keyboard.press('ArrowRight')
    await expect(workflows).toBeFocused()
    await expect(workflows).toHaveAttribute('aria-selected', 'true')
    await expect(component.getByTestId('value')).toHaveText('workflows')
    await expect(component.getByRole('tabpanel')).toContainText(
      'Workflows panel',
    )

    // A disabled tab can be focused but not selected
    await page.keyboard.press('ArrowRight')
    await expect(archive).toBeFocused()
    await expect(archive).toHaveAttribute('aria-disabled', 'true')
    await expect(component.getByTestId('value')).toHaveText('workflows')

    await functions.click()
    await expect(component.getByTestId('value')).toHaveText('functions')
  })

  test('the indicator is under the selected tab', async ({ mount }) => {
    const component = await mount('ui/tabs/UiTabs/Tabs')
    const workflows = component.getByRole('tab', { name: 'Workflows' })
    await workflows.click()
    const indicator = component.locator('[data-slot="tabs-indicator"]')
    await expect(indicator).toHaveAttribute('data-visible', '')
    const tab = await workflows.boundingBox()
    await expect
      .poll(async () => (await indicator.boundingBox())?.x)
      .toBeCloseTo(tab!.x, 0)
    const line = await indicator.boundingBox()
    expect(line!.width).toBeCloseTo(tab!.width, 0)
    expect(line!.y + line!.height).toBeCloseTo(tab!.y + tab!.height, 0)
  })

  test('keepMounted keeps the state of a hidden panel', async ({ mount }) => {
    const component = await mount('ui/tabs/UiTabs/Tabs')
    await component.getByRole('tab', { name: 'Workflows' }).click()
    await component.getByTestId('draft').fill('draft')
    await component.getByRole('tab', { name: 'Functions' }).click()
    await expect(component.getByTestId('draft')).toBeHidden()
    await component.getByRole('tab', { name: 'Workflows' }).click()
    await expect(component.getByTestId('draft')).toHaveValue('draft')
  })

  test('stacked tabs put the icon above the text', async ({ mount }) => {
    const component = await mount('ui/tabs/UiTabs/Tabs', {
      stacked: true,
    } as never)
    const tab = component.getByRole('tab', { name: 'Functions' })
    const icon = await tab.locator('[data-name="ui-icon"]').boundingBox()
    const text = await tab.locator('span').boundingBox()
    expect(icon!.y + icon!.height).toBeLessThanOrEqual(text!.y + 1)
  })

  test('vertical manual tabs: arrows move, Enter selects', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/tabs/UiTabs/Vertical')
    const general = component.getByRole('tab', { name: 'General' })
    const display = component.getByRole('tab', { name: 'Display' })
    await expect(
      component.getByRole('tablist', { name: 'Settings' }),
    ).toHaveAttribute('aria-orientation', 'vertical')
    await expect(general).toHaveAttribute('aria-selected', 'true')
    await general.focus()
    await page.keyboard.press('ArrowDown')
    await expect(display).toBeFocused()
    await expect(display).toHaveAttribute('aria-selected', 'false')
    await page.keyboard.press('Enter')
    await expect(display).toHaveAttribute('aria-selected', 'true')
    await expect(component.getByRole('tabpanel')).toHaveText('Display settings')
  })
})

test.describe('UiWindow', () => {
  test('shows the item of its value, without tab roles', async ({ mount }) => {
    const component = await mount('ui/tabs/UiTabs/Window')
    const window = component.getByTestId('window')
    await expect(window).toHaveText('Chart view')
    await expect(component.getByRole('tab')).toHaveCount(0)
    await component.getByRole('button', { name: 'Table' }).click()
    await expect(window).toHaveText('Table view')
  })

  test('tabs with a null v-model set it to the first tab', async ({
    mount,
  }) => {
    const component = await mount('ui/tabs/UiTabs/Shared')
    await expect(component.getByTestId('value')).toHaveText('chart')
    await expect(component.getByTestId('window')).toHaveText('Chart view')
    await component.getByRole('tab', { name: 'Table' }).click()
    await expect(component.getByTestId('window')).toHaveText('Table view')
    await component.getByRole('button', { name: 'Reset' }).click()
    await expect(component.getByTestId('value')).toHaveText('chart')
    await expect(component.getByTestId('window')).toHaveText('Chart view')
  })
})

test.describe('UiExpansionPanels', () => {
  test('one panel open at a time', async ({ mount, page }) => {
    const component = await mount('ui/expansion/UiExpansionPanels/Panels')
    const shared = component.getByRole('button', { name: 'Shared requests' })
    const mine = component.getByRole('button', { name: 'My requests' })
    await expect(
      component.getByRole('heading', { level: 3, name: 'Shared requests' }),
    ).toBeVisible()
    await expect(shared).toHaveAttribute('aria-expanded', 'false')
    await expect(component.getByText('Requests that others')).toBeHidden()

    await shared.focus()
    await page.keyboard.press('Enter')
    await expect(shared).toHaveAttribute('aria-expanded', 'true')
    await expect(component.getByText('Requests that others')).toBeVisible()
    await expect(component.getByTestId('open')).toHaveText('"requests"')

    await mine.click()
    await expect(mine).toHaveAttribute('aria-expanded', 'true')
    await expect(shared).toHaveAttribute('aria-expanded', 'false')
    await expect(component.getByTestId('open')).toHaveText('"mine"')

    // The open one closes again
    await page.keyboard.press('Space')
    await expect(mine).toHaveAttribute('aria-expanded', 'false')
    await expect(component.getByTestId('open')).toHaveText('null')
  })

  test('multiple panels open together; a disabled one does not', async ({
    mount,
  }) => {
    const component = await mount('ui/expansion/UiExpansionPanels/Panels', {
      multiple: true,
    } as never)
    await component.getByRole('button', { name: 'Shared requests' }).click()
    await component.getByRole('button', { name: 'My requests' }).click()
    await expect(component.getByTestId('open')).toHaveText(
      '["requests","mine"]',
    )
    const archived = component.getByRole('button', { name: 'Archived' })
    await archived.click({ force: true })
    await expect(archived).toHaveAttribute('aria-expanded', 'false')
  })
})

test.describe('UiCard', () => {
  test('header, text and actions', async ({ mount }) => {
    const component = await mount('ui/card/UiCard/Cards')
    const card = component.getByTestId('card-outlined')
    await expect(card.getByText('Card outlined')).toBeVisible()
    await expect(card.getByText('Subtitle')).toBeVisible()
    await expect(card.getByText('Some text in the card.')).toBeVisible()
    await expect(card.getByRole('button', { name: 'Save' })).toBeVisible()
    await expect(card).toHaveCSS('border-top-style', 'solid')
    // Actions at the end when a spacer comes first
    const cardBox = await card.boundingBox()
    const save = await card.getByRole('button', { name: 'Save' }).boundingBox()
    expect(save!.x + save!.width).toBeGreaterThan(
      cardBox!.x + cardBox!.width - 24,
    )
  })

  test('a loading card is busy and shows a bar', async ({ mount }) => {
    const component = await mount('ui/card/UiCard/Cards')
    const card = component.getByTestId('card-loading')
    await expect(card).toHaveAttribute('aria-busy', 'true')
    await expect(card.locator('[data-name="ui-progress-linear"]')).toBeVisible()
    await expect(
      card.getByRole('heading', { level: 3, name: 'Composed card' }),
    ).toBeVisible()
  })

  test('the elevated card has a shadow, the flat one not', async ({
    mount,
  }) => {
    const component = await mount('ui/card/UiCard/Cards')
    await expect(component.getByTestId('card-elevated')).not.toHaveCSS(
      'box-shadow',
      'none',
    )
    await expect(component.getByTestId('card-flat')).toHaveCSS(
      'box-shadow',
      'none',
    )
  })

  test('sheet takes the surface of the theme', async ({ mount }) => {
    const component = await mount('ui/card/UiCard/Sheets', { theme: 'dark' })
    await expect(component.getByTestId('sheet')).toHaveCSS(
      'background-color',
      'rgb(33, 33, 33)',
    )
  })
})

test.describe('UiThemeProvider', () => {
  test('gives part of the page another theme', async ({ mount }) => {
    const component = await mount('ui/theme/UiThemeProvider/Provider')
    const provider = component.getByTestId('provider')
    await expect(provider).toHaveAttribute('data-theme', 'dark')
    await expect(provider).toHaveClass(/v-theme--dark/)
    await expect(provider).toHaveCSS('background-color', 'rgb(18, 18, 18)')
    await expect(provider).toHaveCSS('color', 'rgb(255, 255, 255)')

    // Without a theme it keeps the surrounding one
    const inherit = component.getByTestId('inherit')
    await expect(inherit).not.toHaveAttribute('data-theme')
    await expect(inherit).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  })
})
