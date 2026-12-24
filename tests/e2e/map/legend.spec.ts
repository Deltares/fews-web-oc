import { test, expect, type Page } from '@playwright/test'

const base = '/topology/early_warning/node'

async function switchToSystemUnits(page: Page) {
  await page.getByRole('button', { name: 'User Settings' }).click()
  await page.getByRole('button', { name: 'All settings' }).click()
  await page.getByRole('combobox', { name: 'Unit System' }).click()
  await page.getByRole('option', { name: 'System', exact: true }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByRole('button', { name: 'Close' }).click()
  // Wait for the close animation, so later getByRole('dialog') is unambiguous
  await expect(settings).toBeHidden()
}

function locateLegend(page: Page) {
  return page.getByRole('group', { name: 'Map legend' })
}

/**
 * Checks the title, and that the values are labels of the bar, in this order.
 * The bar may show more values than these.
 */
async function expectLegend(page: Page, values: string[], title: string) {
  const legend = locateLegend(page)
  await expect(legend).toContainText(title)
  await expect(legend.getByRole('img').locator('text')).toContainText(
    values.map((value) => new RegExp(`^\\s*${value.replace('.', '\\.')}\\s*$`)),
  )
}

test.describe('WMS Legend with different display and system units', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(
      `${base}/viewer_wind_gfs/viewer_wind_gfs_forecast/map/noaa_gfs_wind`,
    )

    // Disable animated vectors for the test
    await page.route(
      '**request=GetCapabilities&format=application/json&version=1.3&layers=noaa_gfs_wind',
      async (route) => {
        const response = await route.fetch()
        const json = await response.json()

        if (json.layers) {
          json.layers = json.layers.map((layer: any) => {
            return {
              ...layer,
              animatedVectors: undefined,
            }
          })
        }

        await route.fulfill({ json })
      },
    )
  })

  test('when changing display units the legend should change', async ({
    page,
  }) => {
    await expectLegend(
      page,
      ['0', '12', '24', '36', '48', '60'],
      'Regular scale [knots]',
    )

    await switchToSystemUnits(page)

    await expectLegend(
      page,
      ['0', '6.173', '12.347', '18.52', '24.693', '30.867'],
      'Regular scale [m/s]',
    )
  })

  test('when changing display units the range is reset', async ({ page }) => {
    await expectLegend(
      page,
      ['0', '12', '24', '36', '48', '60'],
      'Regular scale [knots]',
    )

    await page.getByRole('button', { name: 'Layer information' }).click()

    const maxInput = page.getByRole('textbox', { name: 'Max' })
    await maxInput.click()
    await maxInput.fill('100')
    await maxInput.press('Enter')

    await expectLegend(
      page,
      ['0', '20', '40', '60.001', '80.001', '100.001'],
      'Regular scale [knots]',
    )

    await switchToSystemUnits(page)

    await expectLegend(
      page,
      ['0', '6.173', '12.347', '18.52', '24.693', '30.867'],
      'Regular scale [m/s]',
    )
  })
})

test.describe('WMS Legend with the same display and system units', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(
      `${base}/viewer_meteorology_rainfall_forecast/viewer_meteorology_rainfall_forecast_saws_1x1/map/saws1`,
    )
  })

  test('when changing display units the legend should change', async ({
    page,
  }) => {
    await expectLegend(
      page,
      ['0', '2', '10', '20', '30', '50'],
      'Precipitation [mm]',
    )

    await switchToSystemUnits(page)

    await expectLegend(
      page,
      ['0', '2', '10', '20', '30', '50'],
      'Precipitation [mm]',
    )
  })

  test('when changing the range of the legend, the legend should update', async ({
    page,
  }) => {
    await expectLegend(
      page,
      ['0', '2', '10', '20', '30', '50'],
      'Precipitation [mm]',
    )

    await page.getByRole('button', { name: 'Layer information' }).click()

    const maxInput = page.getByRole('textbox', { name: 'Max' })
    await maxInput.click()
    await maxInput.fill('100')
    await maxInput.press('Enter')

    await expectLegend(
      page,
      ['0', '4', '20', '40', '60', '100'],
      'Precipitation [mm]',
    )

    const minInput = page.getByRole('textbox', { name: 'Min' })
    await minInput.click()
    await minInput.fill('20')
    await minInput.press('Enter')

    await expectLegend(
      page,
      ['20', '23.2', '36', '52', '68', '100'],
      'Precipitation [mm]',
    )

    await page
      .getByRole('button', { name: 'Reset current colour scale' })
      .click()

    await expectLegend(
      page,
      ['0', '2', '10', '20', '30', '50'],
      'Precipitation [mm]',
    )
  })

  test('when changing display units the range is reset', async ({ page }) => {
    await expectLegend(
      page,
      ['0', '2', '10', '20', '30', '50'],
      'Precipitation [mm]',
    )

    await page.getByRole('button', { name: 'Layer information' }).click()

    const maxInput = page.getByRole('textbox', { name: 'Max' })
    await maxInput.click()
    await maxInput.fill('100')
    await maxInput.press('Enter')

    await expectLegend(
      page,
      ['0', '4', '20', '40', '60', '100'],
      'Precipitation [mm]',
    )

    await switchToSystemUnits(page)

    await expectLegend(
      page,
      ['0', '2', '10', '20', '30', '50'],
      'Precipitation [mm]',
    )
  })
})
