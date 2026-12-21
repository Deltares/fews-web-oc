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

    const input = page.getByRole('textbox', { name: 'Search', exact: true })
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
    const selected = list.locator('.search-dialog__row--selected')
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
