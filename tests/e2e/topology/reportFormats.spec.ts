import { test, expect } from '@playwright/test'

const base = '/topology/test_nodes/node/report_tests'

const isReportResponse = (contentType: RegExp) => (response: any) =>
  response.url().includes('/reports') &&
  response.status() === 200 &&
  contentType.test(response.headers()['content-type'] ?? '')

test.describe('Report display formats', () => {
  test('html report is loaded and rendered in the viewer', async ({ page }) => {
    const reportResponse = page.waitForResponse(isReportResponse(/text\/html/))
    await page.goto(`${base}/report_html/reports`)
    await reportResponse

    const iframe = page.locator('iframe.report-display-view__item')
    await expect(iframe).toHaveAttribute('src', /^blob:/)
    await expect(
      page.getByRole('button', { name: 'Download Report' }),
    ).toBeVisible()

    const blobType = await iframe.evaluate(async (el: HTMLIFrameElement) => {
      const blob = await (await fetch(el.src)).blob()
      return blob.type
    })
    expect(blobType).toBe('text/html')
    await expect(
      page.frameLocator('iframe.report-display-view__item').locator('body'),
    ).not.toBeEmpty()
  })

  test('pdf report is loaded and rendered as a pdf', async ({ page }) => {
    const reportResponse = page.waitForResponse(
      isReportResponse(/application\/pdf/),
    )
    await page.goto(`${base}/report_pdf/reports`)
    await reportResponse

    const viewer = page.locator(
      '.report-display-view__canvas iframe, .report-display-view__canvas object, .report-display-view__canvas embed',
    )
    await expect(viewer.first()).toHaveAttribute('src', /^blob:/)

    const blobType = await viewer.first().evaluate(async (el: Element) => {
      const src = (el as HTMLIFrameElement).src
      const blob = await (await fetch(src)).blob()
      return blob.type
    })
    expect(blobType).toBe('application/pdf')

    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download Report' }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toMatch(/\.pdf$/)
  })
})
