import { test, expect } from '@playwright/test'

// Lists, tree and virtual scroll of the ui-sdk.dev + Tailwind component
// library (#2422)

test.describe('UiList', () => {
  test('renders a static list of items', async ({ mount }) => {
    const component = await mount('ui/list/UiList/Static')
    const list = component.getByRole('list')
    // The subheader is an item too: a <ul> may only hold <li> (axe "list")
    await expect(list.getByRole('listitem')).toHaveCount(4)
    await expect(list.getByRole('listitem').first()).toHaveText('Locations')
    await expect(list.getByText('Lobith')).toBeVisible()
    await expect(list.getByText('Rhine')).toBeVisible()
    await expect(component.locator('[data-list-action]')).toHaveCount(0)
  })

  test('nav: one tab stop, arrow keys move, links are links', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/list/UiList/Nav')
    const home = component.getByRole('link', { name: 'Home' })
    const docs = component.getByRole('link', { name: 'Documentation' })
    await expect(home).toHaveAttribute('href', '/')
    await expect(docs).toHaveAttribute('href', 'https://example.com/docs')
    await expect(home).toHaveAttribute('aria-current', 'page')

    // The current page is the tab stop
    await expect(home).toHaveAttribute('tabindex', '0')
    await expect(docs).toHaveAttribute('tabindex', '-1')
    await home.focus()
    await page.keyboard.press('ArrowDown')
    await expect(docs).toBeFocused()
    await page.keyboard.press('ArrowDown')
    const group = component.getByRole('button', { name: 'Displays' })
    await expect(group).toBeFocused()
    await expect(group).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Enter')
    await expect(group).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('ArrowDown')
    const rhine = component.getByRole('button', { name: 'Rhine' })
    await expect(rhine).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(component.getByTestId('clicked')).toHaveText('Rhine')

    // End skips the disabled item; the last focused item is the tab stop
    await page.keyboard.press('End')
    await expect(
      component.getByRole('button', { name: 'Refresh' }),
    ).toBeFocused()
    await expect(docs).toHaveAttribute('tabindex', '-1')
    await page.keyboard.press('Home')
    await expect(home).toBeFocused()
  })

  test('nav: a disabled item does not act', async ({ mount }) => {
    const component = await mount('ui/list/UiList/Nav')
    const settings = component.getByRole('button', { name: 'Settings' })
    await expect(settings).toHaveAttribute('aria-disabled', 'true')
    await settings.click({ force: true })
    await expect(component.getByTestId('clicked')).toHaveText('')
  })
})

test.describe('UiListbox', () => {
  test('selects with the arrow keys and Space', async ({ mount, page }) => {
    const component = await mount('ui/list/UiList/Listbox')
    const listbox = component.getByRole('listbox', { name: 'Parameter' })
    const discharge = listbox.getByRole('option', { name: 'Discharge' })
    await expect(discharge).toHaveAttribute('aria-selected', 'true')
    await discharge.click()
    await page.keyboard.press('ArrowDown')
    const precipitation = listbox.getByRole('option', { name: 'Precipitation' })
    await expect(precipitation).toBeFocused()
    await page.keyboard.press('Space')
    await expect(precipitation).toHaveAttribute('aria-selected', 'true')
    await expect(component.getByTestId('value')).toHaveText('precipitation')
    // The disabled last option is skipped: focus wraps to the first
    await page.keyboard.press('ArrowDown')
    const waterlevel = listbox.getByRole('option', { name: 'Water level' })
    await expect(waterlevel).toBeFocused()
    await expect(
      listbox.getByRole('option', { name: 'Temperature' }),
    ).toHaveAttribute('aria-disabled', 'true')
  })

  test('multiple, in groups', async ({ mount }) => {
    const component = await mount('ui/list/UiList/Multiple')
    const listbox = component.getByRole('listbox', { name: 'Time series' })
    await expect(listbox).toHaveAttribute('aria-multiselectable', 'true')
    await expect(listbox.getByRole('group')).toHaveCount(2)
    await listbox
      .getByRole('group', { name: 'Forecast' })
      .getByRole('option', { name: /Water level/ })
      .click()
    await expect(component.getByTestId('value')).toHaveText('q.obs,h.fc')
    await listbox.getByRole('option', { name: 'Discharge' }).first().click()
    await expect(component.getByTestId('value')).toHaveText('h.fc')
  })

  test('virtual: renders a part, reaches the end', async ({ mount, page }) => {
    const component = await mount('ui/list/UiList/VirtualListbox')
    const listbox = component.getByRole('listbox', { name: 'Location' })
    const count = await listbox.getByRole('option').count()
    expect(count).toBeGreaterThan(0)
    expect(count).toBeLessThan(50)
    await listbox
      .getByRole('option', { name: 'Location 0', exact: true })
      .click()
    await page.keyboard.press('End')
    const last = listbox.getByRole('option', { name: 'Location 9999' })
    await expect(last).toBeFocused()
    await expect(last).toBeInViewport()
    await page.keyboard.press('Space')
    await expect(component.getByTestId('value')).toHaveText('loc9999')
  })

  test('virtual: the rows follow when the options shrink', async ({
    mount,
    page,
  }) => {
    const errors: Error[] = []
    page.on('pageerror', (error) => errors.push(error))
    const component = await mount('ui/list/UiList/VirtualListbox')
    await component.getByRole('button', { name: 'Filter' }).click()
    await expect(component.getByRole('option')).toHaveCount(2)
    expect(errors).toEqual([])
  })
})

test.describe('UiVirtualList', () => {
  test('renders a part with the size of the whole', async ({ mount }) => {
    const component = await mount('ui/virtual/UiVirtualList/Nav')
    const list = component.getByRole('list', { name: 'Locations' })
    const items = list.getByRole('listitem')
    expect(await items.count()).toBeLessThan(30)
    await expect(items.first()).toHaveAttribute('aria-setsize', '10000')
  })

  test('nav: arrow keys and End scroll and move focus', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/virtual/UiVirtualList/Nav')
    const first = component.getByRole('button', { name: /Location 0\b/ })
    await expect(first).toHaveAttribute('tabindex', '0')
    await expect(
      component.getByRole('button', { name: /Location 1\b/ }),
    ).toHaveAttribute('tabindex', '-1')
    await first.focus()
    await page.keyboard.press('ArrowDown')
    await expect(
      component.getByRole('button', { name: /Location 1\b/ }),
    ).toBeFocused()
    // The disabled row is skipped, both ways
    await page.keyboard.press('ArrowDown')
    const third = component.getByRole('button', { name: /Location 3\b/ })
    await expect(third).toBeFocused()
    await expect(third).toHaveAttribute('tabindex', '0')
    await page.keyboard.press('ArrowUp')
    await expect(
      component.getByRole('button', { name: /Location 1\b/ }),
    ).toBeFocused()
    await page.keyboard.press('End')
    const last = component.getByRole('button', { name: /Location 9999\b/ })
    await expect(last).toBeFocused()
    await expect(last).toBeInViewport()
    await page.keyboard.press('Enter')
    await expect(component.getByTestId('clicked')).toHaveText('loc9999')
  })

  test('asks for more at the end', async ({ mount }) => {
    const component = await mount('ui/virtual/UiVirtualList/LoadMore')
    await expect(component.getByTestId('count')).toHaveText('50')
    await component
      .getByRole('list', { name: 'Locations' })
      .evaluate((el) => el.parentElement!.scrollTo(0, 1e6))
    await expect(component.getByTestId('count')).not.toHaveText('50')
  })
})

test.describe('UiTree', () => {
  test('arrow keys move, expand and select', async ({ mount, page }) => {
    const component = await mount('ui/tree/UiTree/Basic')
    const tree = component.getByRole('tree', { name: 'Topology' })
    const rhine = tree.getByRole('treeitem', { name: 'Rhine' })
    await expect(rhine).toHaveAttribute('aria-expanded', 'true')
    await expect(rhine).toHaveAttribute('tabindex', '0')
    await rhine.focus()
    await page.keyboard.press('ArrowDown')
    const lobith = tree.getByRole('treeitem', { name: 'Lobith' })
    await expect(lobith).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(lobith).toHaveAttribute('aria-selected', 'true')
    await expect(component.getByTestId('value')).toHaveText('lobith')
    await expect(component.getByTestId('action')).toHaveText('lobith')

    await page.keyboard.press('ArrowLeft')
    await expect(rhine).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(rhine).toHaveAttribute('aria-expanded', 'false')
    await expect(lobith).toBeHidden()
    await page.keyboard.press('ArrowDown')
    const meuse = tree.getByRole('treeitem', { name: 'Meuse' })
    await expect(meuse).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(meuse).toHaveAttribute('aria-expanded', 'true')
  })

  test('a press on a branch expands it', async ({ mount }) => {
    const component = await mount('ui/tree/UiTree/Basic')
    const meuse = component.getByRole('treeitem', { name: 'Meuse' })
    await meuse.getByText('Meuse').click()
    await expect(meuse).toHaveAttribute('aria-expanded', 'true')
    await expect(
      component.getByRole('treeitem', { name: 'Venlo' }),
    ).toBeVisible()
  })

  test('checkboxes with a mixed state', async ({ mount, page }) => {
    const component = await mount('ui/tree/UiTree/Checkable')
    const tree = component.getByRole('tree', { name: 'Locations' })
    const ijssel = tree.getByRole('treeitem', { name: 'IJssel' })
    const rhine = tree.getByRole('treeitem', { name: 'Rhine' })
    await expect(ijssel).toHaveAttribute('aria-checked', 'mixed')
    await expect(rhine).toHaveAttribute('aria-checked', 'mixed')
    const kampen = tree.getByRole('treeitem', { name: 'Kampen' })
    await kampen.focus()
    await page.keyboard.press('Space')
    await expect(ijssel).toHaveAttribute('aria-checked', 'true')
    await expect(component.getByTestId('checked')).toHaveText('olst,kampen')
  })

  test('links navigate and mark the current page', async ({ mount }) => {
    const component = await mount('ui/tree/UiTree/Links')
    const home = component.getByRole('treeitem', { name: 'Home' })
    await expect(home).toBeVisible()
    await expect(home).toHaveAttribute('aria-current', 'page')
    await expect(home.locator('a')).toHaveAttribute('href', '/')
    await expect(
      component.getByRole('treeitem', { name: 'Documentation' }).locator('a'),
    ).toHaveAttribute('href', 'https://example.com/docs')
  })

  test('current shows when the items arrive later', async ({ mount }) => {
    const component = await mount('ui/tree/UiTree/LateLinks')
    await component.getByRole('button', { name: 'Load' }).click()
    const home = component.getByRole('treeitem', { name: 'Home' })
    await expect(home).toBeVisible()
    await expect(home).toHaveAttribute('aria-current', 'page')
  })

  test('virtual: renders a part of a large tree', async ({ mount, page }) => {
    const component = await mount('ui/tree/UiTree/Virtual')
    const tree = component.getByRole('tree', { name: 'Locations' })
    const count = await tree.getByRole('treeitem').count()
    expect(count).toBeGreaterThan(0)
    expect(count).toBeLessThan(40)
    const group0 = tree.getByRole('treeitem', { name: 'Group 0', exact: true })
    await group0.focus()
    await page.keyboard.press('ArrowRight')
    await expect(group0).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('End')
    const last = tree.getByRole('treeitem', { name: 'Group 99' })
    await expect(last).toBeFocused()
    await expect(last).toBeInViewport()
    expect(await tree.getByRole('treeitem').count()).toBeLessThan(40)
  })
})

test.describe('UiTimeline', () => {
  test('a list of events with one tab stop', async ({ mount, page }) => {
    const component = await mount('ui/timeline/UiTimeline/Log')
    const timeline = component.getByRole('list', { name: 'Log' })
    const items = timeline.getByRole('listitem')
    await expect(items).toHaveCount(3)
    await expect(items.first()).toHaveAccessibleName(/Import started/)
    await expect(items.first().locator('time')).toHaveAttribute(
      'datetime',
      '2024-05-01T10:00:00Z',
    )
    await expect(items.first()).toHaveAttribute('tabindex', '0')
    await expect(items.nth(1)).toHaveAttribute('tabindex', '-1')
    await items.first().focus()
    await page.keyboard.press('ArrowDown')
    await expect(items.nth(1)).toBeFocused()
    await page.keyboard.press('End')
    await expect(items.nth(2)).toBeFocused()
  })

  test('steps mark the current one', async ({ mount }) => {
    const component = await mount('ui/timeline/UiTimeline/Steps')
    const items = component.getByRole('listitem')
    await expect(items.nth(1)).toHaveAttribute('aria-current', 'step')
    await expect(items.nth(0)).toHaveAttribute('data-complete', '')
  })
})
