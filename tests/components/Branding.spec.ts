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
// The app bar of the Deltares default style sheet, and of the test brand
const navy = 'rgb(8, 12, 128)' // #080c80
const yellow = 'rgb(255, 204, 0)' // #ffcc00, the "light" test app bar
const darkGreen = 'rgb(11, 61, 46)' // #0b3d2e, the "primary" bar, dark theme
// The test brand logo for light backgrounds is green, for dark ones white
const logoForLightBackgrounds = /%230b6e4f/
const logoForDarkBackgrounds = /%23ffffff/

function parts(component: Locator) {
  return {
    bar: component.getByTestId('app-bar'),
    brand: component.getByTestId('app-bar-brand'),
    logo: component.getByTestId('app-bar-brand').locator('img'),
    name: component.getByTestId('app-bar-name'),
    save: component.getByRole('button', { name: 'Save' }),
    cancel: component.getByRole('button', { name: 'Cancel' }),
    vBtn: component.getByTestId('v-btn'),
    vBtnSecondary: component.getByTestId('v-btn-secondary'),
  }
}

/** The number of constructed style sheets with this text */
function countStyleSheets(page: Page, text: string) {
  return page.evaluate(
    (text) =>
      document.adoptedStyleSheets.filter((sheet) =>
        Array.from(sheet.cssRules, (rule) => rule.cssText)
          .join('\n')
          .includes(text),
      ).length,
    text,
  )
}

function brandingTokens(page: Page) {
  return countStyleSheets(page, '@layer theme {')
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

  test('uses the dark palette in a dark theme', async ({ mount }) => {
    const component = await mount('branding/Branding/AppBar', {
      brand: true,
      theme: 'dark',
    })
    const p = parts(component)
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

// The app bar colour and the logo on it (#2459)
test.describe('app bar colour', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`is the style sheet colour without branding (${theme})`, async ({
      mount,
      page,
    }) => {
      const component = await mount('branding/Branding/AppBar', { theme })
      const p = parts(component)
      await expect(p.bar).toHaveCSS('background-color', navy)
      await expect(p.bar).toHaveCSS('color', white)
      expect(await countStyleSheets(page, '--weboc-app-bar-color')).toBe(0)
    })

    test(`shows the logo for dark backgrounds on the navy bar (${theme})`, async ({
      mount,
    }) => {
      const component = await mount('branding/Branding/AppBar', {
        brand: true,
        theme,
      })
      const p = parts(component)
      await expect(p.bar).toHaveCSS('background-color', navy)
      await expect(p.logo).toHaveAttribute('src', logoForDarkBackgrounds)
    })

    test(`has black text and the logo for light backgrounds on a light bar (${theme})`, async ({
      mount,
    }) => {
      const component = await mount('branding/Branding/AppBar', {
        brand: true,
        appBar: 'light',
        theme,
      })
      const p = parts(component)
      // The branding wins over the colour of the style sheet
      await expect(p.bar).toHaveCSS('background-color', yellow)
      await expect(p.bar).toHaveCSS('color', black)
      await expect(p.name).toHaveCSS('color', black)
      await expect(p.logo).toHaveAttribute('src', logoForLightBackgrounds)
    })
  }

  test('matches the logo to the text on a mid-colour style sheet bar', async ({
    mount,
  }) => {
    const component = await mount('branding/Branding/AppBar', {
      brand: true,
      styleSheetBar: '#1e88e5',
    })
    const p = parts(component)
    await expect(p.bar).toHaveCSS('background-color', 'rgb(30, 136, 229)')
    await expect(p.bar).toHaveCSS('color', black)
    await expect(p.logo).toHaveAttribute('src', logoForLightBackgrounds)
  })

  test('uses the brand colour for "primary", with white text', async ({
    mount,
  }) => {
    const component = await mount('branding/Branding/AppBar', {
      brand: true,
      appBar: 'primary',
    })
    const p = parts(component)
    await expect(p.bar).toHaveCSS('background-color', brandLight)
    await expect(p.bar).toHaveCSS('color', white)
    await expect(p.name).toHaveCSS('color', white)
    await expect(p.logo).toHaveAttribute('src', logoForDarkBackgrounds)
  })

  test('uses the dark colour of the app bar in a dark theme', async ({
    mount,
  }) => {
    const component = await mount('branding/Branding/AppBar', {
      brand: true,
      appBar: 'primary',
      theme: 'dark',
    })
    const p = parts(component)
    await expect(p.bar).toHaveCSS('background-color', darkGreen)
    await expect(p.bar).toHaveCSS('color', white)
    await expect(p.logo).toHaveAttribute('src', logoForDarkBackgrounds)
  })

  test('goes back to the style sheet colour without branding', async ({
    mount,
  }) => {
    await mount('branding/Branding/AppBar', { brand: true, appBar: 'light' })
    const component = await mount('branding/Branding/AppBar')
    await expect(parts(component).bar).toHaveCSS('background-color', navy)
    await expect(parts(component).bar).toHaveCSS('color', white)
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
    await expect(page).toHaveTitle('Sign in – Delft-FEWS Web OC')
  })

  test('fits on a phone', async ({ mount, page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const component = await mount('branding/Branding/Login')
    const button = component.getByRole('button', { name: 'Login' })
    // The style sheet with the layout is loaded after the view
    await expect(component.getByTestId('login-main')).toHaveCSS(
      'background-image',
      /getijdenland/,
    )
    await expect
      .poll(async () => {
        const box = (await button.boundingBox())!
        return Math.abs(box.x + box.width / 2 - 195)
      })
      .toBeLessThan(1)
  })

  for (const [theme, logo] of [
    ['light', logoForLightBackgrounds],
    ['dark', logoForDarkBackgrounds],
  ] as const) {
    test(`shows the logo for the page theme (${theme})`, async ({ mount }) => {
      const component = await mount('branding/Branding/Login', {
        brand: true,
        appBar: 'light',
        theme,
      })
      await expect(component.getByRole('img')).toHaveAttribute('src', logo)
    })
  }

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
    await expect(page).toHaveTitle('Sign in – Acme Flood Forecasting')
  })
})

for (const { width, deviceScaleFactor, image } of [
  { width: 1440, deviceScaleFactor: 1, image: 'getijdenland_small' },
  { width: 1280, deviceScaleFactor: 2, image: 'getijdenland_small' },
  { width: 1440, deviceScaleFactor: 2, image: 'getijdenland' },
  { width: 2570, deviceScaleFactor: 1, image: 'getijdenland' },
]) {
  test.describe(`login view of ${width}px at ${deviceScaleFactor}x`, () => {
    test.use({ viewport: { width, height: 800 }, deviceScaleFactor })

    test('has a background with enough pixels', async ({ mount }) => {
      const component = await mount('branding/Branding/Login')
      await expect(component.getByTestId('login-main')).toHaveCSS(
        'background-image',
        new RegExp(String.raw`_${image}\.jpg`),
      )
    })
  })
}

// Screenshots of the app bar and login view, default and branded, in both
// themes. Linux baselines, like ui/Style.spec.ts; update them with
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

  // A light and a dark (brand colour) app bar of the branding (#2459)
  for (const appBar of ['light', 'primary']) {
    for (const theme of ['light', 'dark'] as const) {
      const name = `AppBar-brand-${appBar}-bar-${theme}`
      test(name, async ({ mount, page }) => {
        const component = await mount('branding/Branding/AppBar', {
          brand: true,
          appBar,
          theme,
        })
        await page.evaluate(() => document.fonts.ready)
        await expect(component).toHaveScreenshot(`${name}.png`)
      })
    }
  }
})
