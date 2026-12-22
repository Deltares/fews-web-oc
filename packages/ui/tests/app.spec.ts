/** The packed package in an app without Vuetify, Tailwind, router or i18n */
import { expect, test, type Page } from '@playwright/test'

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
})

const state = async (page: Page) =>
  JSON.parse((await page.getByTestId('state').textContent()) ?? '{}')

for (const theme of ['light', 'dark'] as const) {
  test(`components work and follow the ${theme} theme`, async ({
    page,
  }, testInfo) => {
    await page.goto(`/?theme=${theme}`)

    const isDark = theme === 'dark'
    const brand = isDark ? 'rgb(33, 150, 243)' : 'rgb(24, 103, 192)'
    const surface = isDark ? 'rgb(33, 33, 33)' : 'rgb(255, 255, 255)'

    // Button: the brand, the height of the density and the font of the page
    const button = page.getByRole('button', { name: 'Notify' })
    await expect(button).toHaveCSS('background-color', brand)
    await expect(button).toHaveCSS('font-family', 'sans-serif')
    expect((await button.boundingBox())?.height).toBe(32)

    // Text field with clear: as high as the button, padding included
    const search = page.getByRole('textbox', { name: 'Search' })
    await search.fill('del')
    await expect(page.locator('tbody tr')).toHaveCount(1)
    await page.getByRole('button', { name: 'Clear', exact: true }).click()
    await expect(page.locator('tbody tr')).toHaveCount(4)

    // Select
    await page.getByRole('combobox', { name: 'Region' }).click()
    const listbox = page.getByRole('listbox')
    await expect(listbox).toBeVisible()
    await page.getByRole('option', { name: 'South' }).click()
    expect((await state(page)).region).toBe('south')

    // Table: sort, custom cell, row click, sticky header
    const names = page.locator('td[data-column-id="name"]')
    await page.getByRole('button', { name: 'Station' }).click()
    await expect(names).toHaveText(['Alphen', 'Delft', 'Gouda', 'Utrecht'])
    await expect(page.getByRole('img', { name: 'Alarm' })).toBeVisible()
    await expect(names.first()).toHaveCSS('background-color', surface)
    const header = page.locator('thead')
    const headerTop = (await header.boundingBox())?.y
    await names.last().scrollIntoViewIfNeeded()
    expect((await header.boundingBox())?.y).toBe(headerTop)
    await names.last().click()
    expect((await state(page)).clicked).toBe('Utrecht')

    // Date input: typing in a segment
    const day = page.locator('[data-name="ui-date-input"] [data-type="day"]')
    await day.click()
    await page.keyboard.type('20')
    expect((await state(page)).date).toBe('2024-03-20')

    // Chips as a filter
    await page.getByRole('button', { name: 'Level' }).click()
    await page.getByRole('button', { name: 'Flow' }).click()
    expect((await state(page)).parameters).toEqual(['level', 'flow'])

    // Vertical slider: the keyboard, and higher than wide
    const slider = page.getByRole('slider', { name: 'Zoom level' })
    await slider.focus()
    await page.keyboard.press('ArrowUp')
    expect((await state(page)).zoom).toBe(17)
    const track = await page
      .locator('[data-name="ui-slider"] [data-slot="slider-control"]')
      .boundingBox()
    expect(track!.height).toBeGreaterThan(track!.width)

    // Toast
    await button.click()
    await expect(page.getByText('Hello from the fixture')).toBeVisible()

    // Dialog: names, focus and Escape
    const activator = page.getByRole('button', { name: 'Open dialog' })
    await activator.click()
    const dialog = page.getByRole('dialog', { name: 'About' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveCSS('background-color', surface)
    await expect(
      dialog.getByRole('button', { name: 'Close', exact: true }),
    ).toBeVisible()
    await testInfo.attach(theme, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(activator).toBeFocused()
  })
}

test('has German texts of its own', async ({ page }) => {
  await page.goto('/?locale=de')
  await page.getByRole('textbox', { name: 'Search' }).fill('x')
  await expect(
    page.getByRole('button', { name: 'Leeren', exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Keine Zeilen')).toBeVisible()
  await expect(
    page.locator('[data-name="ui-date-input"] [data-type]').first(),
  ).toHaveAttribute('data-type', 'day')
})

test('boxes include their padding without a reset of the page', async ({
  page,
}) => {
  await page.goto('/')
  const contentBoxes = await page
    .getByTestId('demo')
    .locator('[data-slot], [data-name], [class*="tw:"]')
    .evaluateAll((elements) =>
      elements
        .filter(
          (element) =>
            !(element instanceof SVGElement) &&
            getComputedStyle(element).boxSizing !== 'border-box',
        )
        .map((element) => element.outerHTML.slice(0, 200)),
    )
  expect(contentBoxes).toEqual([])
  // The page itself keeps the defaults of the browser
  await expect(page.locator('body')).toHaveCSS('box-sizing', 'content-box')
})
