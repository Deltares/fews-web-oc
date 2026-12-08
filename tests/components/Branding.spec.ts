import { test, expect, type Locator, type Page } from '@playwright/test'

// Organisation branding (#2416): app bar, login view and brand colour tokens,
// with the test brand of src/components/branding/Branding.story.ts and with
// no config (the Deltares default)

const deltaresBlue = 'rgb(24, 103, 192)' // #1867c0
const deltaresBlueDark = 'rgb(33, 150, 243)' // #2196f3
const white = 'rgb(255, 255, 255)'
const black = 'rgb(0, 0, 0)'
// The generated palette for primary #0b6e4f and secondary #ffcc00
const brandLight = 'rgb(11, 110, 79)' // #0b6e4f, passes AA on white
const brandDark = 'rgb(15, 154, 111)' // #0f9a6f, lightened for #212121
const secondaryLight = 'rgb(144, 115, 0)' // #907300, #ffcc00 adjusted

function parts(component: Locator) {
  return {
    brand: component.getByTestId('app-bar-brand'),
    logo: component.getByTestId('app-bar-brand').locator('img'),
    name: component.getByTestId('app-bar-name'),
    save: component.getByRole('button', { name: 'Save' }),
    cancel: component.getByRole('button', { name: 'Cancel' }),
    vBtn: component.getByTestId('v-btn'),
    vBtnSecondary: component.getByTestId('v-btn-secondary'),
  }
}

async function brandingTokens(page: Page) {
  return page.locator('#weboc-branding-tokens').count()
}

test.describe('app bar', () => {
  test('looks as before without a branding config', async ({ mount, page }) => {
    const component = await mount('branding/Branding/AppBar')
    const p = parts(component)

    await expect(p.logo).toHaveAttribute('src', '/images/logo.png')
    await expect(p.logo).toHaveAttribute('alt', 'Delft-FEWS Web OC logo')
    await expect(p.name).toHaveCount(0)
    await expect(p.save).toHaveCSS('background-color', deltaresBlue)
    await expect(p.save).toHaveCSS('color', white)
    await expect(p.vBtn).toHaveCSS('background-color', deltaresBlue)
    await expect(p.save).toHaveCSS('border-radius', '4px')
    await expect(p.save).toHaveCSS('text-transform', 'none')
    expect(await brandingTokens(page)).toBe(0)
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-button-text',
      /./,
    )
  })

  test('shows the brand name, logo, colours and style', async ({
    mount,
    page,
  }) => {
    const component = await mount('branding/Branding/AppBar', { brand: true })
    const p = parts(component)

    await expect(p.name).toHaveText('Acme Flood Forecasting')
    await expect(p.logo).toHaveAttribute('src', /^data:image\/svg\+xml,/)
    // Decorative next to the name
    await expect(p.logo).toHaveAttribute('alt', '')
    await expect(p.save).toHaveCSS('background-color', brandLight)
    await expect(p.save).toHaveCSS('color', white)
    await expect(p.cancel).toHaveCSS('color', brandLight)
    // Vuetify follows the brand
    await expect(p.vBtn).toHaveCSS('background-color', brandLight)
    await expect(p.vBtnSecondary).toHaveCSS('background-color', secondaryLight)
    // Shape (through the ui.shape default) and button text from the brand
    await expect(page.locator('html')).toHaveAttribute('data-shape', 'pill')
    await expect(p.save).toHaveCSS('border-radius', '9999px')
    await expect(page.locator('html')).toHaveAttribute(
      'data-button-text',
      'uppercase',
    )
    await expect(p.save).toHaveCSS('text-transform', 'uppercase')
  })

  test('uses the dark logo and dark palette in a dark theme', async ({
    mount,
  }) => {
    const light = await mount('branding/Branding/AppBar', { brand: true })
    const lightLogo = await parts(light).logo.getAttribute('src')

    const component = await mount('branding/Branding/AppBar', {
      brand: true,
      theme: 'dark',
    })
    const p = parts(component)
    await expect(p.logo).not.toHaveAttribute('src', lightLogo!)
    await expect(p.save).toHaveCSS('background-color', brandDark)
    // White on the lightened brand colour fails AA, so the text is black
    await expect(p.save).toHaveCSS('color', black)
    await expect(p.vBtn).toHaveCSS('background-color', brandDark)
  })

  test('looks as before in a dark theme without a config', async ({
    mount,
  }) => {
    const component = await mount('branding/Branding/AppBar', {
      theme: 'dark',
    })
    const p = parts(component)
    await expect(p.save).toHaveCSS('background-color', deltaresBlueDark)
    await expect(p.vBtn).toHaveCSS('background-color', deltaresBlueDark)
  })

  test('removes the brand again', async ({ mount, page }) => {
    await mount('branding/Branding/AppBar', { brand: true })
    const component = await mount('branding/Branding/AppBar')
    await expect(parts(component).save).toHaveCSS(
      'background-color',
      deltaresBlue,
    )
    await expect(parts(component).vBtn).toHaveCSS(
      'background-color',
      deltaresBlue,
    )
    expect(await brandingTokens(page)).toBe(0)
  })
})

test.describe('login view', () => {
  test('looks as before without a branding config', async ({ mount, page }) => {
    const component = await mount('branding/Branding/Login')
    await expect(
      component.getByRole('heading', { name: 'Delft-FEWS Web OC' }),
    ).toBeVisible()
    await expect(component.getByRole('img')).toHaveCount(0)
    // The background of css/login.css
    await expect(component.getByTestId('login-main')).toHaveCSS(
      'background-image',
      /getijdenland/,
    )
    await expect(page).toHaveTitle('Delft-FEWS Web OC')
  })

  test('shows the brand logo, name and background', async ({ mount, page }) => {
    const component = await mount('branding/Branding/Login', { brand: true })
    await expect(
      component.getByRole('heading', { name: 'Acme Flood Forecasting' }),
    ).toBeVisible()
    await expect(
      component.getByRole('img', { name: 'Acme Flood Forecasting logo' }),
    ).toBeVisible()
    await expect(component.getByTestId('login-main')).toHaveCSS(
      'background-image',
      /data:image\/svg\+xml/,
    )
    await expect(component.getByRole('button', { name: 'Login' })).toHaveCSS(
      'background-color',
      brandLight,
    )
    await expect(page).toHaveTitle('Acme Flood Forecasting')
  })
})

// Screenshots of the app bar and login view, default and branded, in both
// themes. Linux baselines, like Style.spec.ts; update them with
// `npm run test:component:screenshots`.
test.describe('screenshots', () => {
  test.skip(
    process.platform !== 'linux',
    'Baselines are Linux screenshots; run npm run test:component:screenshots',
  )
  // Small, so the baselines with the login photo stay small
  test.use({ viewport: { width: 640, height: 400 } })

  for (const story of ['AppBar', 'Login']) {
    for (const brand of [false, true]) {
      for (const theme of ['light', 'dark'] as const) {
        const name = `${story}-${brand ? 'brand' : 'default'}-${theme}`
        test(name, async ({ mount, page }) => {
          const component = await mount(`branding/Branding/${story}`, {
            brand,
            theme,
          })
          await page.evaluate(() => document.fonts.ready)
          const target = story === 'Login' ? page : component
          await expect(target).toHaveScreenshot(`${name}.png`)
        })
      }
    }
  }
})
