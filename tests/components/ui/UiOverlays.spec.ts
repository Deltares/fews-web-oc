import { test, expect, type Locator, type Page } from '@playwright/test'

// Overlays of the ui-sdk.dev + Tailwind component library (#2421)

async function center(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Element has no bounding box')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function background(locator: Locator) {
  return locator.evaluate((el) => getComputedStyle(el).backgroundColor)
}

/** A real finger through CDP; returns the release */
async function press(page: Page, locator: Locator) {
  const cdp = await page.context().newCDPSession(page)
  const start = await center(locator)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [start],
  })
  const release = async () => {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await cdp.detach()
  }
  release.move = (dx: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: start.x + dx, y: start.y }],
    })
  return release
}

async function tap(page: Page, locator: Locator) {
  await (
    await press(page, locator)
  )()
}

test.describe('UiTooltip', () => {
  test('opens after a delay on hover', async ({ mount, page }) => {
    const component = await mount('ui/tooltip/UiTooltip/Tooltips')
    const button = component.getByRole('button', { name: 'Download' })
    await button.hover()
    const tip = page.getByRole('tooltip', { name: /as CSV/ })
    await page.waitForTimeout(200)
    await expect(tip).toBeHidden()
    await expect(tip).toBeVisible()
    await expect(button).toHaveAttribute('aria-describedby', /.+/)
    await page.mouse.move(0, 0)
    await expect(tip).toBeHidden()
  })

  test('opens at once on keyboard focus and closes on Escape', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/tooltip/UiTooltip/Tooltips', {
      delay: 5000,
    })
    await page.keyboard.press('Tab')
    await expect(
      component.getByRole('button', { name: 'Refresh' }),
    ).toBeFocused()
    const tip = page.getByRole('tooltip', { name: 'Refresh' })
    await expect(tip).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(tip).toBeHidden()
  })

  test('is placed inside the window near an edge', async ({ mount, page }) => {
    await page.setViewportSize({ width: 360, height: 400 })
    const component = await mount('ui/tooltip/UiTooltip/Tooltips', {
      delay: 0,
    })
    await component.getByRole('button', { name: 'Download' }).hover()
    const tip = page.getByRole('tooltip', { name: /as CSV/ })
    await expect(tip).toBeVisible()
    const box = await tip.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(360)
  })

  test('follows the dark theme', async ({ mount, page }) => {
    const component = await mount('ui/tooltip/UiTooltip/Tooltips', {
      theme: 'dark',
      delay: 0,
    })
    await component.getByRole('button', { name: 'Refresh' }).hover()
    const tip = page.locator('[data-name="ui-tooltip"]', { hasText: 'Refresh' })
    await expect(tip).toBeVisible()
    expect(await background(tip)).toBe('rgb(163, 163, 163)')
  })

  test.describe('with a touch screen', () => {
    test.use({ hasTouch: true, isMobile: true })

    test('opens on a long press without clicking', async ({ mount, page }) => {
      const component = await mount('ui/tooltip/UiTooltip/Tooltips')
      const button = component.getByRole('button', { name: 'Refresh' })
      const tip = page.locator('[data-name="ui-tooltip"]', {
        hasText: 'Refresh',
      })
      const release = await press(page, button)
      await expect(tip).toBeVisible()
      await release()
      await expect(tip).toBeVisible()
      await expect(component.getByTestId('clicks')).toHaveText('0')

      await tap(page, component.getByTestId('clicks'))
      await expect(tip).toBeHidden()
    })

    test('a tap clicks and a drag cancels the hold', async ({
      mount,
      page,
    }) => {
      const component = await mount('ui/tooltip/UiTooltip/Tooltips')
      const button = component.getByRole('button', { name: 'Refresh' })
      await tap(page, button)
      await expect(component.getByTestId('clicks')).toHaveText('1')

      const release = await press(page, button)
      await release.move(40)
      await page.waitForTimeout(700)
      await release()
      await expect(
        page.locator('[data-name="ui-tooltip"]', { hasText: 'Refresh' }),
      ).toBeHidden()
    })

    test('a toggleable tooltip opens with a tap', async ({ mount, page }) => {
      const component = await mount('ui/tooltip/UiTooltip/Tooltips')
      await tap(
        page,
        component.getByRole('button', { name: 'About this forecast' }),
      )
      await expect(
        page.locator('[data-name="ui-tooltip"]', { hasText: 'national' }),
      ).toBeVisible()
    })
  })
})

test.describe('UiDialog', () => {
  test('traps focus, closes on Escape and returns focus', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 })
    const component = await mount('ui/dialog/UiDialog/Dialogs')
    const edit = component.getByRole('button', { name: 'Edit' })
    await edit.click()
    const dialog = page.getByRole('dialog', { name: 'Edit location' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute('aria-modal', 'true')
    await expect(dialog).not.toHaveAttribute('data-fullscreen')

    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab')
      expect(
        await dialog.evaluate((el) => el.contains(document.activeElement)),
      ).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(edit).toBeFocused()
    await expect(component.getByTestId('result')).toHaveText('closed')
  })

  test('closes on a press outside and with its close button', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 })
    const component = await mount('ui/dialog/UiDialog/Dialogs')
    await component.getByRole('button', { name: 'Edit' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit location' })
    await expect(dialog).toBeVisible()
    await page.mouse.click(5, 5)
    await expect(dialog).toBeHidden()

    await component.getByRole('button', { name: 'Edit' }).click()
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(dialog).toBeHidden()
  })

  // Playwright's getByRole still finds inert elements, so check the attribute
  // and the browser's accessibility tree, which is what screen readers get.
  test('hides the page from assistive technology while open', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 })
    const component = await mount('ui/dialog/UiDialog/Dialogs')
    const run = component.getByRole('button', { name: 'Run' })
    const isInert = () => run.evaluate((el) => el.closest('[inert]') !== null)
    const cdp = await page.context().newCDPSession(page)
    const inAxTree = async () => {
      const { nodes } = await cdp.send('Accessibility.getFullAXTree')
      return nodes.some((node) => !node.ignored && node.name?.value === 'Run')
    }
    expect(await isInert()).toBe(false)
    expect(await inAxTree()).toBe(true)

    await component.getByRole('button', { name: 'Edit' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit location' })
    await expect(dialog).toBeVisible()
    // The page is made inert after the dialog renders, so poll for it
    await expect.poll(isInert).toBe(true)
    await expect.poll(inAxTree).toBe(false)

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect.poll(isInert).toBe(false)
    await expect.poll(inAxTree).toBe(true)
    await cdp.detach()
  })

  test('a persistent dialog stays open', async ({ mount, page }) => {
    await page.setViewportSize({ width: 1024, height: 768 })
    const component = await mount('ui/dialog/UiDialog/Dialogs')
    await component.getByRole('button', { name: 'Run' }).click()
    const dialog = page.getByRole('dialog', { name: 'Run workflow' })
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await page.mouse.click(5, 5)
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
  })

  test('nests a dialog, Escape closes only the top one', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 })
    const component = await mount('ui/dialog/UiDialog/Dialogs')
    await component.getByRole('button', { name: 'Edit' }).click()
    const edit = page.getByRole('dialog', { name: 'Edit location' })
    await edit.getByRole('button', { name: 'Reset…' }).click()
    const nested = page.getByRole('dialog', { name: 'Discard changes?' })
    await expect(nested).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(nested).toBeHidden()
    await expect(edit).toBeVisible()
  })

  test('fills the window on a phone', async ({ mount, page }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    const component = await mount('ui/dialog/UiDialog/Dialogs')
    await component.getByRole('button', { name: 'Edit' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit location' })
    await expect(dialog).toHaveAttribute('data-fullscreen', '')
    await expect
      .poll(async () => {
        const box = await dialog.boundingBox()
        return box && [box.x, box.y, box.width, box.height].map(Math.round)
      })
      .toEqual([0, 0, 375, 667])
  })

  test('is centred and not fullscreen with fullscreen false', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    const component = await mount('ui/dialog/UiDialog/Dialogs', {
      fullscreen: false,
    })
    await component.getByRole('button', { name: 'Edit' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit location' })
    await expect(dialog).toBeVisible()
    await expect
      .poll(async () => Math.round((await dialog.boundingBox())!.width))
      .toBe(375 - 32)
    expect((await dialog.boundingBox())!.height).toBeLessThan(667)
  })

  test('follows the dark theme', async ({ mount, page }) => {
    await page.setViewportSize({ width: 1024, height: 768 })
    const component = await mount('ui/dialog/UiDialog/Dialogs', {
      theme: 'dark',
    })
    await component.getByRole('button', { name: 'Edit' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit location' })
    await expect(dialog).toBeVisible()
    expect(await background(dialog)).toBe('rgb(33, 33, 33)')
  })
})

test.describe('UiPopover', () => {
  test('opens next to its activator and closes on Escape', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/popover/UiPopover/Popovers')
    const filter = component.getByRole('button', { name: 'Filter' })
    await filter.click()
    const popover = page.getByRole('dialog', { name: 'Filter locations' })
    await expect(popover).toBeVisible()
    const [trigger, content] = await Promise.all([
      filter.boundingBox(),
      popover.boundingBox(),
    ])
    expect(content!.y).toBeGreaterThanOrEqual(trigger!.y + trigger!.height)

    await page.keyboard.press('Escape')
    await expect(popover).toBeHidden()
    await expect(filter).toBeFocused()
  })

  test('closes on a press outside and from its content', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/popover/UiPopover/Popovers')
    const filter = component.getByRole('button', { name: 'Filter' })
    await filter.click()
    const popover = page.getByRole('dialog', { name: 'Filter locations' })
    await expect(popover).toBeVisible()
    await page.mouse.click(300, 300)
    await expect(popover).toBeHidden()

    await filter.click()
    await popover.getByRole('textbox').fill('Kaub')
    await popover.getByRole('button', { name: 'Apply' }).click()
    await expect(popover).toBeHidden()
    await expect(component.getByTestId('applied')).toHaveText('Kaub')
  })

  test('stays open while the user works next to it when persistent', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/popover/UiPopover/Persistent')
    const activator = component.getByRole('button', { name: 'Filter' })
    const popover = page.getByRole('dialog', { name: 'Filter locations' })
    await activator.click()
    await expect(popover).toBeVisible()

    await component.getByRole('button', { name: 'Clicked 0' }).click()
    await expect(
      component.getByRole('button', { name: 'Clicked 1' }),
    ).toBeFocused()
    await expect(popover).toBeVisible()
    await activator.click()
    await expect(popover).toBeHidden()

    await activator.click()
    await page.keyboard.press('Escape')
    await expect(popover).toBeHidden()
    await expect(activator).toBeFocused()
  })
})

test.describe('UiPopover as a sheet', () => {
  test('slides up along the bottom of the window and closes on Escape', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/popover/UiPopover/Sheet')
    const filter = component.getByRole('button', { name: 'Filter' })
    await filter.click()
    const sheet = page.getByRole('dialog', { name: 'Filter locations' })
    await expect(sheet).toBeVisible()
    await expect(sheet).toHaveAttribute('data-presentation', 'sheet')
    const viewport = page.viewportSize()!
    // Wait for the sheet to come to rest at the bottom
    await expect
      .poll(async () => {
        const box = (await sheet.boundingBox())!
        return Math.round(box.y + box.height)
      })
      .toBe(viewport.height)
    const box = (await sheet.boundingBox())!
    expect(box.x).toBe(0)
    expect(box.width).toBe(viewport.width)

    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    await expect(filter).toBeFocused()
  })
})

test.describe('UiNestedMenu', () => {
  test('opens submenus from data with the keyboard', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/menu/UiMenu/NestedData')
    await component.getByRole('button', { name: 'Navigate' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitem', { name: 'Rivers' })).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('menuitem', { name: 'Rhine' })).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('menuitem', { name: 'Lobith' })).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(page.getByRole('menuitem', { name: 'Rhine' })).toBeFocused()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
  })

  test('renders links and emits the selected item', async ({ mount, page }) => {
    const component = await mount('ui/menu/UiMenu/NestedData')
    await component.getByRole('button', { name: 'Navigate' }).click()
    const docs = page.getByRole('menuitem', { name: 'Documentation' })
    await expect(docs).toHaveAttribute('href', 'https://example.com/docs')
    await expect(docs).toHaveAttribute('target', '_blank')

    const archive = page.getByRole('menuitem', { name: 'Archive' })
    await expect(archive).not.toHaveAttribute('href')
    const url = page.url()
    await archive.click({ force: true })
    expect(page.url()).toBe(url)
    await expect(component.getByTestId('selected')).toHaveText('')

    await page.getByRole('menuitem', { name: 'Rivers' }).hover()
    await page.getByRole('menuitem', { name: 'Meuse' }).click()
    await expect(component.getByTestId('selected')).toHaveText('meuse')
    await expect(page.getByRole('menu')).toHaveCount(0)
  })

  test('closes on a press outside', async ({ mount, page }) => {
    const component = await mount('ui/menu/UiMenu/NestedData')
    await component.getByRole('button', { name: 'Navigate' }).click()
    await expect(page.getByRole('menu')).toBeVisible()
    await page.mouse.click(400, 300)
    await expect(page.getByRole('menu')).toHaveCount(0)
  })
})

test.describe('UiToastRegion', () => {
  test('announces a toast in a labelled region', async ({ mount, page }) => {
    const component = await mount('ui/toast/UiToast/Toasts')
    await component.getByRole('button', { name: 'Success' }).click()
    const region = page.getByRole('region', { name: 'Notifications' })
    const toast = region.locator('[data-name="ui-toast"]')
    await expect(toast).toHaveText(/Workflow started/)
    await expect(toast).toHaveAttribute('data-type', 'success')
    expect(await background(toast)).toBe('rgb(76, 175, 80)')
  })

  test('closes with its close button and runs its action', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/toast/UiToast/Toasts', {
      duration: 60000,
    })
    await component.getByRole('button', { name: 'Error' }).click()
    const region = page.getByRole('region', { name: 'Notifications' })
    const error = region.locator('[data-name="ui-toast"]', {
      hasText: 'Download failed',
    })
    await expect(error).toContainText('The server did not respond.')
    await error.getByRole('button', { name: 'Close' }).click()
    await expect(error).toHaveCount(0)

    await component.getByRole('button', { name: 'Undo' }).click()
    await region.getByRole('button', { name: 'Undo' }).click()
    await expect(
      region.locator('[data-name="ui-toast"]', { hasText: 'Restored' }),
    ).toBeVisible()
  })

  test('closes after its duration', async ({ mount, page }) => {
    const component = await mount('ui/toast/UiToast/Toasts', {
      duration: 500,
    })
    await component.getByRole('button', { name: 'Info' }).click()
    const toast = page.locator('[data-name="ui-toast"]')
    await expect(toast).toBeVisible()
    await expect(toast).toHaveCount(0)
  })

  test('takes the pointer only where a toast is', async ({ mount, page }) => {
    const component = await mount('ui/toast/UiToast/Toasts', {
      duration: 60000,
    })
    const region = page.locator('[data-name="ui-toast-region"]')
    const topmost = (target: Locator) =>
      target.evaluate((element) => {
        const { left, top, width, height } = element.getBoundingClientRect()
        const hit = document.elementFromPoint(
          left + width / 2,
          top + height / 2,
        )
        return element.contains(hit)
      })
    expect((await region.boundingBox())!.height).toBeGreaterThan(0)
    expect(await topmost(region)).toBe(false)

    await component.getByRole('button', { name: 'Default' }).click()
    const toast = region.locator('[data-name="ui-toast"]')
    await expect(toast).toBeVisible()
    await expect.poll(() => topmost(toast)).toBe(true)
  })

  test('stays on screen at the bottom on a phone', async ({ mount, page }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    const component = await mount('ui/toast/UiToast/Toasts', {
      duration: 60000,
    })
    await component.getByRole('button', { name: 'Default' }).click()
    const toast = page.locator('[data-name="ui-toast"]')
    await expect(toast).toBeVisible()
    const box = await toast.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(375)
    expect(box!.y + box!.height).toBeLessThanOrEqual(667)
    expect(box!.y).toBeGreaterThan(667 / 2)
  })

  test('follows the dark theme', async ({ mount, page }) => {
    const component = await mount('ui/toast/UiToast/Toasts', {
      theme: 'dark',
    })
    await component.getByRole('button', { name: 'Default' }).click()
    const toast = page.locator('[data-name="ui-toast"]')
    expect(await background(toast)).toBe('rgb(163, 163, 163)')
  })
})
