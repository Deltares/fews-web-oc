import { test, expect, type Page } from '@playwright/test'
import { describeFromVersion } from '../utils/versionedTest'
import fs from 'fs'

const mapUrl =
  'topology/early_warning/node/viewer_coastal_water_temp/viewer_coastal_water_temp_d3d/map/kzn_z_temperature_d3d'

async function enableDataDownloadTools(page: Page) {
  await page.getByRole('button', { name: 'User Settings' }).click()
  await page.getByRole('button', { name: 'All settings' }).click()
  const toggle = page.getByRole('switch', {
    name: 'Show map data download',
  })
  // check() instead of click(): the FEWS config may already enable the tools.
  await toggle.check()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByRole('button', { name: 'Close' }).click()
  // Wait for the close animation, so later getByRole('dialog') is unambiguous
  await expect(settings).toBeHidden()
}

describeFromVersion('202502', 'Download NetCDF', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(mapUrl)
    await enableDataDownloadTools(page)
  })

  test('should show the Data download button on the map', async ({ page }) => {
    const downloadButton = page.getByTitle('Download data')
    await expect(downloadButton).toBeVisible()
  })

  test('should open the download dialog when clicking the download button', async ({
    page,
  }) => {
    const downloadButton = page.getByTitle('Download data')
    await downloadButton.click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('Download data')).toBeVisible()
  })

  test('should have start and end time pre-filled from layer capabilities', async ({
    page,
  }) => {
    const downloadButton = page.getByTitle('Download data')
    await downloadButton.click()

    const dialog = page.getByRole('dialog')
    for (const name of ['Start date and time', 'End date and time']) {
      const segments = dialog
        .getByRole('group', { name })
        .getByRole('spinbutton')
      // Day, month, year, hour and minute
      await expect(segments.nth(4)).toBeVisible()

      // Times should be pre-filled from layer capabilities: a segment has a
      // value only when it is filled in
      for (const segment of await segments.all()) {
        await expect(segment).toHaveAttribute('aria-valuenow', /\d/)
      }
    }
  })

  test('should download a full grid NetCDF file as a zip containing .nc files', async ({
    page,
  }) => {
    test.setTimeout(60_000)

    const downloadButton = page.getByTitle('Download data')
    await downloadButton.click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()

    // Full Grid should be selected by default
    await expect(dialog.getByText('Full Grid')).toBeVisible()

    // Set up the download promise before clicking download
    const downloadPromise = page.waitForEvent('download', { timeout: 50_000 })
    await dialog.getByRole('button', { name: 'Download' }).click()

    const download = await downloadPromise
    const downloadPath = await download.path()
    expect(downloadPath).toBeDefined()

    // Read the file and verify it is a valid zip (magic bytes: PK\x03\x04)
    const fileBuffer = fs.readFileSync(downloadPath)
    expect(fileBuffer[0]).toBe(0x50) // 'P'
    expect(fileBuffer[1]).toBe(0x4b) // 'K'
    expect(fileBuffer[2]).toBe(0x03)
    expect(fileBuffer[3]).toBe(0x04)

    // Verify the file has a reasonable size (at least 1KB)
    expect(fileBuffer.length).toBeGreaterThan(1024)
  })

  test('should show point cloud options when selecting Point Cloud download type', async ({
    page,
  }) => {
    const downloadButton = page.getByTitle('Download data')
    await downloadButton.click()

    const dialog = page.getByRole('dialog').getByText('Full Grid')
    await expect(dialog).toBeVisible()

    // Switch to Point Cloud download type
    await dialog.click()
    await page.getByRole('option', { name: 'Point Cloud' }).click()

    // The draw bounding box button should appear
    await expect(
      page.getByRole('button', { name: 'Draw Bounding Box' }),
    ).toBeVisible()

    // Download button should be disabled without a bounding box
    await expect(
      page
        .getByRole('dialog')
        .getByRole('button', { name: 'Download', exact: true }),
    ).toBeDisabled()
  })

  test('should close the dialog when clicking cancel', async ({ page }) => {
    const downloadButton = page.getByTitle('Download data')
    await downloadButton.click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()

    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).not.toBeVisible()
  })
})
