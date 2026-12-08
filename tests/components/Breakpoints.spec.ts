import { test, expect, type Locator, type Page } from '@playwright/test'

// Vuetify's display config follows useBreakpoints (#2417)

const temporary = /v-navigation-drawer--temporary/

async function at(page: Page, width: number) {
  await page.setViewportSize({ width, height: 600 })
}

function drawers(component: Locator) {
  return {
    main: component.getByTestId('main-drawer'),
    wide: component.getByTestId('wide-drawer'),
    mobile: component.getByTestId('mobile'),
  }
}

test('a drawer is an overlay below 768px, like our mobile', async ({
  mount,
  page,
}) => {
  await at(page, 767)
  const d = drawers(await mount('plugins/display/Drawers'))
  await expect(d.mobile).toHaveText('true')
  await expect(d.main).toHaveClass(temporary)

  await at(page, 768)
  await expect(d.mobile).toHaveText('false')
  await expect(d.main).not.toHaveClass(temporary)
})

test('a wide drawer stays an overlay below 1280px', async ({ mount, page }) => {
  await at(page, 1024)
  const d = drawers(await mount('plugins/display/Drawers'))
  await expect(d.main).not.toHaveClass(temporary)
  await expect(d.wide).toHaveClass(temporary)

  await at(page, 1280)
  await expect(d.wide).not.toHaveClass(temporary)
})
