import {
  expect,
  test,
  type Page,
  type PlaywrightTestArgs,
} from '@playwright/test'
import { expectNoViolations } from './axe'

// Headless Chromium hides scrollbars, so the frame would never have to shrink
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

/** A scrollbar that takes room on every platform, also where they overlay */
const SCROLLBARS = '::-webkit-scrollbar { width: 15px; height: 15px }'

async function mountScrolling(
  mount: PlaywrightTestArgs['mount'],
  page: Page,
  story: string,
) {
  const component = await mount(`views/ReportsDisplayView/${story}`)
  // The Content Security Policy blocks a style tag
  await page.evaluate((css) => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(css)
    document.adoptedStyleSheets.push(sheet)
  }, SCROLLBARS)
  const iframe = component.locator('iframe')
  await expect(iframe).toBeVisible()
  await expect(iframe).not.toHaveClass(/loading/)
  // Widening takes a few messages; wait until the frame has settled
  await page.waitForTimeout(500)
  const metrics = await component
    .locator('.report-display-view__canvas')
    .evaluate((el) => ({
      scrollbar: el.offsetWidth - el.clientWidth,
      overflowY: el.scrollHeight - el.clientHeight,
      overflowX: el.scrollWidth - el.clientWidth,
      scrollWidth: el.scrollWidth,
    }))
  expect(metrics.scrollbar).toBeGreaterThan(0)
  expect(metrics.overflowY).toBeGreaterThan(0)
  return { component, iframe, metrics }
}

test.describe('ReportsDisplayView', () => {
  for (const story of [
    'Default',
    'NoDoctype',
    'FullWidthBody',
    'FullWidthNoDoctype',
    'ViewportBlock',
  ]) {
    test(`${story}: no horizontal scrollbar next to the vertical one`, async ({
      mount,
      page,
    }) => {
      const { metrics } = await mountScrolling(mount, page, story)
      expect(metrics.overflowX).toBe(0)
    })
  }

  for (const story of ['WideReport', 'WideNoDoctype', 'WideFullWidthBody']) {
    test(`${story}: scrolls horizontally, no further than needed`, async ({
      mount,
      page,
    }) => {
      const { metrics } = await mountScrolling(mount, page, story)
      expect(metrics.scrollWidth).toBeGreaterThanOrEqual(1600)
      expect(metrics.scrollWidth).toBeLessThan(1700)
    })
  }

  test('can be focused and scrolled with the keyboard', async ({
    mount,
    page,
  }) => {
    const { component } = await mountScrolling(mount, page, 'Default')
    const canvas = component.locator('.report-display-view__canvas')
    await component.getByRole('button', { name: 'Download report' }).focus()
    await page.keyboard.press('Tab')
    await expect(canvas).toBeFocused()
    await page.keyboard.press('PageDown')
    await expect
      .poll(() => canvas.evaluate((el) => el.scrollTop))
      .toBeGreaterThan(0)
  })

  test('keeps the focus in the report area after a retry', async ({
    mount,
    page,
  }) => {
    const component = await mount('views/ReportsDisplayView/ReportFailed')
    await component.getByRole('button', { name: 'Try again' }).press('Enter')
    await expect(component.locator('iframe')).toBeVisible()
    await expect(page.locator('.report-display-view__canvas')).toBeFocused()
  })

  test('aligns the toolbar, shows the time and sets the frame title', async ({
    mount,
    page,
  }) => {
    const component = await mount('views/ReportsDisplayView/Default')
    const iframe = component.locator('iframe')
    await expect(iframe).toBeVisible()
    await expect(iframe).toHaveAttribute(
      'title',
      'Daily basin overview report — 24 Dec 2026, 01:00 CET',
    )

    // Analysis time label is on the same horizontal line as its combobox and
    // does not touch the top edge of the toolbar
    const toolbar = component.locator('[data-name="ui-toolbar"]')
    const label = component.getByText('Analysis time', { exact: true })
    const combobox = component.getByRole('combobox', { name: 'Analysis time' })
    const [toolbarBox, labelBox, comboBox] = await Promise.all([
      toolbar.boundingBox(),
      label.boundingBox(),
      combobox.boundingBox(),
    ])
    expect(toolbarBox).not.toBeNull()
    expect(labelBox).not.toBeNull()
    expect(comboBox).not.toBeNull()
    expect(labelBox!.y - toolbarBox!.y).toBeGreaterThanOrEqual(6)
    const labelCentre = labelBox!.y + labelBox!.height / 2
    const comboCentre = comboBox!.y + comboBox!.height / 2
    expect(Math.abs(labelCentre - comboCentre)).toBeLessThanOrEqual(2)

    // Trigger displays zone, age, and Current; dropdown list shows zone and Current without age
    await expect(combobox).toContainText(
      '24 Dec 2026, 01:00 CET · 26 h old · Current',
    )
    await combobox.click()
    const listbox = page.getByRole('listbox', { name: 'Analysis time' })
    await expect(
      listbox.getByRole('option', {
        name: '24 Dec 2026, 01:00 CET · 26 h old · Current',
      }),
    ).toBeVisible()
    await expect(
      listbox.getByRole('option', { name: '23 Dec 2026, 01:00 CET' }),
    ).toBeVisible()

    // Selecting an older analysis time loads it and updates the frame title
    await listbox
      .getByRole('option', { name: '23 Dec 2026, 01:00 CET' })
      .click()
    await expect(combobox).toContainText('23 Dec 2026, 01:00 CET · 50 h old')
    await expect(iframe).toHaveAttribute(
      'title',
      'Daily basin overview report — 23 Dec 2026, 01:00 CET',
    )

    // Wait for the newly selected report iframe to finish resizing before
    // testing that foreign postMessage events are ignored
    await expect(iframe).not.toHaveClass(/loading/)
    const heightBefore = await iframe.evaluate(
      (el) => el.getBoundingClientRect().height,
    )
    expect(heightBefore).toBeGreaterThan(0)
    await page.evaluate(() => {
      window.postMessage(
        {
          type: 'reactive-iframe-resize',
          height: 9999,
          contentWidth: 5000,
          viewportWidth: 800,
        },
        window.location.origin,
      )
    })
    await page.waitForTimeout(150)
    const heightAfter = await iframe.evaluate(
      (el) => el.getBoundingClientRect().height,
    )
    expect(heightAfter).toBe(heightBefore)
  })

  test('shows loading, error with retry, list error, empty, and no longer available states', async ({
    mount,
  }) => {
    const loading = await mount('views/ReportsDisplayView/Loading')
    await expect(loading.getByRole('status')).toContainText('Loading report')

    const failed = await mount('views/ReportsDisplayView/ReportFailed')
    const alert = failed.getByRole('alert')
    await expect(alert).toContainText('This report could not be loaded.')
    await expect(alert).toContainText('Analysis time 24 Dec 2026, 01:00 CET')
    await failed.getByRole('button', { name: 'Try again' }).click()
    await expect(failed.locator('iframe')).toBeVisible()

    const listFailed = await mount('views/ReportsDisplayView/ListFailed')
    await expect(listFailed.getByRole('alert')).toContainText(
      'The list of reports could not be loaded.',
    )
    await listFailed.getByRole('button', { name: 'Try again' }).click()
    await expect(listFailed.locator('iframe')).toBeVisible()

    const empty = await mount('views/ReportsDisplayView/Empty')
    await expect(empty.getByRole('status')).toContainText('No report available')

    const missing = await mount('views/ReportsDisplayView/NoLongerAvailable')
    await expect(missing.getByRole('alert')).toContainText(
      'This report is no longer available.',
    )
    await missing.getByRole('button', { name: 'Show current report' }).click()
    await expect(missing.locator('iframe')).toBeVisible()
  })

  test('has no axe violations in light/dark and compact/touch', async ({
    mount,
    page,
  }) => {
    for (const theme of ['light', 'dark'] as const) {
      for (const density of ['compact', 'touch'] as const) {
        await mount('views/ReportsDisplayView/Default', { theme, density })
        await expectNoViolations(page, '[data-testid="ui-frame"]')

        await mount('views/ReportsDisplayView/ReportFailed', { theme, density })
        await expectNoViolations(page, '[data-testid="ui-frame"]')
      }
    }
  })
})
