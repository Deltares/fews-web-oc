import { test, expect, type Locator } from '@playwright/test'

// One theme for the Vuetify components and src/components/ui (#2415)

const green = 'rgb(76, 175, 80)' // success
const orange = 'rgb(251, 140, 0)' // warning

function color(locator: Locator) {
  return locator.evaluate((el) => getComputedStyle(el).color)
}

function background(locator: Locator) {
  return locator.evaluate((el) => getComputedStyle(el).backgroundColor)
}

test.describe('theme', () => {
  test.use({ colorScheme: 'light' })

  test('switches a Vuetify and a ui component together', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/theme/Theme/Toggle')
    const html = page.locator('html')
    const vuetifyCard = component.getByTestId('vuetify-card')
    const vuetifyButton = component.getByTestId('v-btn')
    const uiCard = component.getByTestId('ui-card')
    const uiButton = component.getByRole('button', { name: 'Our button' })

    await expect(component.getByTestId('theme')).toHaveText('light')
    await expect(html).toHaveAttribute('data-theme', 'light')
    expect(await background(vuetifyCard)).toBe('rgb(255, 255, 255)')
    expect(await background(uiCard)).toBe('rgb(255, 255, 255)')
    expect(await background(vuetifyButton)).toBe('rgb(24, 103, 192)')
    expect(await background(uiButton)).toBe('rgb(24, 103, 192)')
    expect(await color(vuetifyCard)).toBe('color(srgb 0 0 0 / 0.87)')
    expect(await color(uiCard)).toBe('rgba(0, 0, 0, 0.87)')

    await component.getByRole('button', { name: 'Toggle theme' }).click()

    await expect(component.getByTestId('theme')).toHaveText('dark')
    await expect(html).toHaveAttribute('data-theme', 'dark')
    await expect(html).toHaveClass(/\bdark\b/)
    await expect(vuetifyCard).toHaveClass(/v-theme--dark/)
    await expect(vuetifyCard).toHaveCSS('background-color', 'rgb(33, 33, 33)')
    await expect(uiCard).toHaveCSS('background-color', 'rgb(33, 33, 33)')
    await expect(vuetifyButton).toHaveCSS(
      'background-color',
      'rgb(33, 150, 243)',
    )
    await expect(uiButton).toHaveCSS('background-color', 'rgb(33, 150, 243)')
    // Vuetify reports its text colour as color(srgb …), the same colour
    expect(await color(vuetifyCard)).toBe('color(srgb 1 1 1)')
    expect(await color(uiCard)).toBe('rgb(255, 255, 255)')

    await component.getByRole('button', { name: 'Toggle theme' }).click()
    await expect(html).toHaveAttribute('data-theme', 'light')
    await expect(vuetifyCard).toHaveClass(/v-theme--light/)
    await expect(uiCard).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  })

  test('tw:dark: does not apply to a light subtree in a dark one', async ({
    mount,
  }) => {
    const component = await mount('ui/theme/Theme/Toggle')
    await expect(component.getByTestId('theme')).toHaveText('light')
    expect(await color(component.getByTestId('probe'))).toBe(green)
    expect(await color(component.getByTestId('light-probe'))).toBe(green)
    expect(await color(component.getByTestId('dark-probe'))).toBe(orange)

    await component.getByRole('button', { name: 'Toggle theme' }).click()
    await expect(component.getByTestId('probe')).toHaveCSS('color', orange)
    expect(await color(component.getByTestId('light-probe'))).toBe(green)
    expect(await color(component.getByTestId('dark-probe'))).toBe(orange)
    // The tokens follow the nearest theme as well
    expect(await background(component.getByTestId('light-subtree'))).toBe(
      'rgb(255, 255, 255)',
    )
  })
})

test.describe('theme from the system', () => {
  test.use({ colorScheme: 'dark' })

  test('follows prefers-color-scheme when set to automatic', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/theme/Theme/Toggle')
    await expect(component.getByTestId('theme')).toHaveText('dark')
    await expect(component.getByTestId('vuetify-card')).toHaveClass(
      /v-theme--dark/,
    )

    await page.emulateMedia({ colorScheme: 'light' })
    await expect(component.getByTestId('theme')).toHaveText('light')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expect(component.getByTestId('vuetify-card')).toHaveClass(
      /v-theme--light/,
    )
  })
})
