import { test, expect } from '@playwright/test'

for (const viewport of [
  { width: 1920, height: 1080 },
  { width: 390, height: 844 },
]) {
  test(`virtualizes 20,000 locations at ${viewport.width}px`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize(viewport)
    // A ResizeObserver loop is reported to the window, not as a page error
    // (#2508): scrolling while the dialog scales in caused one
    await page.addInitScript(() => {
      const errors: string[] = []
      Object.assign(window, { resizeObserverErrors: errors })
      window.addEventListener('error', (event) => {
        if (event.message.includes('ResizeObserver loop')) {
          errors.push(event.message)
        }
      })
    })
    await mount('dialog/SearchDialog/ManyLocations')

    const list = page.locator('.search-dialog__virtual-scroll')
    const rows = list.locator('[data-search-item-id]')
    await expect(rows.first()).toBeVisible()
    await expect.poll(() => rows.count()).toBeLessThan(100)
    await expect
      .poll(() => list.evaluate((element) => element.clientHeight))
      .toBeLessThan(viewport.height)
    // 20,000 rows of 40px (compact)
    await expect
      .poll(() => list.evaluate((element) => element.scrollHeight))
      .toBeGreaterThan(790_000)

    await list.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await expect(
      list.locator('[data-search-item-id="station-19999"]'),
    ).toBeVisible()
    await expect.poll(() => rows.count()).toBeLessThan(100)

    const input = page.getByRole('combobox', {
      name: 'Search locations and routes',
    })
    await input.fill('STATION 19999')
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('Station 19999')

    await input.fill('')
    await expect(rows.first()).toHaveAttribute(
      'data-search-item-id',
      'station-0',
    )
    await expect.poll(() => rows.count()).toBeLessThan(100)

    for (let index = 0; index < 40; index++) {
      await input.press('ArrowDown')
    }
    const selected = list.locator('[data-highlighted]')
    await expect(selected).toHaveAttribute('data-search-item-id', 'station-40')
    await expect(selected).toBeInViewport()
    await expect.poll(() => rows.count()).toBeLessThan(100)

    expect(
      await page.evaluate(
        () =>
          (window as unknown as { resizeObserverErrors: string[] })
            .resizeObserverErrors,
      ),
    ).toEqual([])
  })
}

// useBreakpoints: mobile is below 768px (Tailwind md), Vuetify's was 1145px
for (const [width, fullscreen] of [
  [390, true],
  [800, false],
  [1280, false],
] as const) {
  test(`is ${fullscreen ? '' : 'not '}fullscreen at ${width}px`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await mount('dialog/SearchDialog/ManyLocations')
    const dialog = page.getByRole('dialog', { name: 'Search' })
    await expect(dialog).toBeVisible()
    if (fullscreen) {
      await expect(dialog).toHaveAttribute('data-fullscreen')
    } else {
      await expect(dialog).not.toHaveAttribute('data-fullscreen')
      const box = await dialog.boundingBox()
      expect(box?.width).toBeLessThanOrEqual(900)
      expect(box?.width).toBeLessThan(width)
    }
  })
}

test('is a combobox that points to the highlighted option', async ({
  mount,
  page,
}) => {
  await mount('dialog/SearchDialog/Tree')
  const input = page.getByRole('combobox', {
    name: 'Search locations and routes',
  })
  await expect(input).toBeFocused()
  const listbox = page.getByRole('listbox')
  const options = listbox.getByRole('option')
  // The group rows Routes and Locations aren't options
  await expect(options).toHaveText([
    /Rivers/,
    /Rhine/,
    /Meuse/,
    /Basin/,
    /Gauge A/,
    /Gauge B/,
  ])
  await expect(input).toHaveAttribute(
    'aria-activedescendant',
    (await options.first().getAttribute('id'))!,
  )

  await input.press('ArrowDown')
  await expect(options.nth(1)).toHaveAttribute('data-highlighted')
  await expect(input).toHaveAttribute(
    'aria-activedescendant',
    (await options.nth(1).getAttribute('id'))!,
  )
})

test('expands and collapses the highlighted item with the arrow keys', async ({
  mount,
  page,
}) => {
  await mount('dialog/SearchDialog/Tree')
  const input = page.getByRole('combobox', {
    name: 'Search locations and routes',
  })
  const options = page.getByRole('option')
  await expect(options).toHaveCount(6)

  await input.press('ArrowLeft')
  await expect(options).toHaveText([/Rivers/, /Basin/, /Gauge A/, /Gauge B/])
  await expect(options.first()).toHaveAttribute('data-highlighted')

  await input.press('ArrowRight')
  await expect(options).toHaveCount(6)

  // On an item without children the arrow keys move the caret
  await input.fill('ga')
  await expect(options).toHaveText([/Basin/, /Gauge A/, /Gauge B/])
  await input.press('ArrowDown')
  await expect(options.nth(1)).toHaveAttribute('data-highlighted')
  await input.press('ArrowLeft')
  await expect(options).toHaveCount(3)
  expect(
    await input.evaluate((el: HTMLInputElement) => el.selectionStart),
  ).toBe(1)
})

test('expands with the chevron without running the item', async ({
  mount,
  page,
}) => {
  await mount('dialog/SearchDialog/Tree')
  const options = page.getByRole('option')
  const route = page.getByTestId('route')
  await expect(route).toHaveText('/')

  await options
    .filter({ hasText: 'Basin' })
    .locator('.search-dialog__expand-button')
    .click()
  await expect(options).toHaveText([/Rivers/, /Rhine/, /Meuse/, /Basin/])
  await expect(route).toHaveText('/')
  await expect(
    page.getByRole('combobox', { name: 'Search locations and routes' }),
  ).toBeFocused()
})

test('opens a route with Enter and toggles a parent route', async ({
  mount,
  page,
}) => {
  await mount('dialog/SearchDialog/Tree')
  const input = page.getByRole('combobox', {
    name: 'Search locations and routes',
  })
  const options = page.getByRole('option')
  const route = page.getByTestId('route')

  await input.press('Enter')
  await expect(options).toHaveText([/Rivers/, /Basin/, /Gauge A/, /Gauge B/])
  await expect(route).toHaveText('/')
  await input.press('Enter')
  await expect(options).toHaveCount(6)

  await input.press('ArrowDown')
  await input.press('Enter')
  await expect(route).toHaveText('/topology/node/rivers/rhine')
})

test('selects a location with a click', async ({ mount, page }) => {
  await mount('dialog/SearchDialog/Tree')
  const input = page.getByRole('combobox', {
    name: 'Search locations and routes',
  })
  await input.fill('gauge b')
  await page.getByRole('option', { name: /Gauge B/ }).click()
  await expect(page.getByTestId('route')).toHaveText('/map/location/gauge-b')
})

test('clears the search with Escape, then closes', async ({ mount, page }) => {
  await mount('dialog/SearchDialog/Tree')
  const dialog = page.getByRole('dialog', { name: 'Search' })
  const input = page.getByRole('combobox', {
    name: 'Search locations and routes',
  })
  await input.fill('rhine')
  await input.press('Escape')
  await expect(input).toHaveValue('')
  await expect(dialog).toBeVisible()
  await input.press('Escape')
  await expect(dialog).toBeHidden()
})

test('closes with the search shortcut', async ({ mount, page }) => {
  await mount('dialog/SearchDialog/Tree')
  const dialog = page.getByRole('dialog', { name: 'Search' })
  await expect(dialog).toBeVisible()
  await page
    .getByRole('combobox', { name: 'Search locations and routes' })
    .press('ControlOrMeta+k')
  await expect(dialog).toBeHidden()
})

test('lets an agent search and open a route', async ({ mount, page }) => {
  await mount('dialog/SearchDialog/Tree')
  await expect(page.getByRole('option')).toHaveCount(6)

  const result = await page.evaluate(() => {
    const { searchAgent } = window as unknown as {
      searchAgent: ReturnType<typeof import('@ui-sdk/vue/agent').createAgent>
    }
    return searchAgent.act({
      steps: [
        {
          ref: 'locations and routes',
          action: 'setQuery',
          args: ['rhine'],
        },
        {
          ref: 'locations and routes',
          action: 'run',
          args: ['topology:default:rhine'],
        },
      ],
    })
  })
  expect(result.ok).toBe(true)
  await expect(page.getByTestId('route')).toHaveText(
    '/topology/node/rivers/rhine',
  )
})

test('switches the search mode with the Locations and Routes toggles', async ({
  mount,
  page,
}) => {
  await mount('dialog/SearchDialog/Tree')
  const input = page.getByRole('combobox', {
    name: 'Search locations and routes',
  })
  const locations = page.getByRole('button', { name: 'Search only locations' })
  const routes = page.getByRole('button', { name: 'Search only routes' })
  const options = page.getByRole('option')
  await expect(page.getByRole('group', { name: 'Search mode' })).toBeVisible()
  await expect(locations).toHaveAttribute('aria-pressed', 'false')

  await input.fill('r')
  await locations.click()
  await expect(input).toHaveValue('@r')
  await expect(input).toBeFocused()
  await expect(locations).toHaveAttribute('aria-pressed', 'true')
  await expect(options).toHaveText([])

  await routes.click()
  await expect(input).toHaveValue('#r')
  await expect(routes).toHaveAttribute('aria-pressed', 'true')
  await expect(locations).toHaveAttribute('aria-pressed', 'false')
  await expect(options).toHaveText([/Rivers/, /Rhine/, /Meuse/])

  await routes.click()
  await expect(input).toHaveValue('r')
  await expect(routes).toHaveAttribute('aria-pressed', 'false')
  await expect(input).toBeFocused()

  // Typing a prefix presses its toggle
  await input.fill('@')
  await expect(locations).toHaveAttribute('aria-pressed', 'true')
})

test('does not take the report selection to the map', async ({
  mount,
  page,
}) => {
  await mount('dialog/SearchDialog/OnReportPage')
  await page.getByRole('option', { name: /Gauge A/ }).click()
  await page.keyboard.press('Escape')

  const route = page.getByTestId('route')
  await expect(route).toContainText('/location/gauge-a')
  await expect(route).toContainText('sidePanel=share')
  await expect(route).not.toContainText('report=Daily')
})
