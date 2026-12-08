import { test, expect, type Locator, type Page } from '@playwright/test'

// Tooltips are reachable on a touch screen with a long press (#2417)

const story = 'plugins/tooltipTouch/Default'

/** The tooltip's content: its root element stays when it is closed */
function tooltip(page: Page, text: string) {
  return page.locator('.v-tooltip > .v-overlay__content', { hasText: text })
}

async function center(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Element has no bounding box')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/**
 * A real finger: touch events from the browser, with the click and the
 * emulated mouse events it sends after a tap. Returns the release; `move`
 * drags the finger and `secondFinger` puts another finger down.
 */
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
  release.secondFinger = () =>
    cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [start, { x: start.x + 100, y: start.y + 100 }],
    })
  return release
}

async function tap(page: Page, locator: Locator) {
  await (
    await press(page, locator)
  )()
}

test.describe('tooltips with a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('open on a long press without clicking', async ({ mount, page }) => {
    const component = await mount(story)
    const button = component.getByRole('button', { name: 'Refresh' })
    const refreshTip = tooltip(page, 'Refresh the data')

    const release = await press(page, button)
    // Opens while the finger is still down
    await expect(refreshTip).toBeVisible()
    await release()
    await expect(refreshTip).toBeVisible()
    // The hold does not run the button's action
    await expect(component.getByTestId('clicks')).toHaveText('0')

    // The next touch closes it
    await tap(page, component.getByTestId('clicks'))
    await expect(refreshTip).toBeHidden()
  })

  test('open from the v-tooltip directive', async ({ mount, page }) => {
    const component = await mount(story)
    const release = await press(page, component.getByTestId('status'))
    await expect(tooltip(page, 'Last updated')).toBeVisible()
    await release()
    // No text selection from the hold
    expect(await page.evaluate(() => String(getSelection()))).toBe('')
  })

  test('still click after a hold when no tooltip opens', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    const button = component.getByRole('button', { name: 'Open time' })
    const release = await press(page, button)
    await page.waitForTimeout(800)
    await release()
    await expect(component.getByTestId('clicks')).toHaveText('1')
    await expect(tooltip(page, 'Not shown')).toBeHidden()
  })

  test('do not open when the finger drags away', async ({ mount, page }) => {
    const component = await mount(story)
    const button = component.getByRole('button', { name: 'Refresh' })
    const release = await press(page, button)
    await release.move(30)
    await page.waitForTimeout(800)
    await expect(tooltip(page, 'Refresh the data')).toBeHidden()
    await release()
  })

  test('do not open when a second finger touches', async ({ mount, page }) => {
    const component = await mount(story)
    const button = component.getByRole('button', { name: 'Refresh' })
    const release = await press(page, button)
    await release.secondFinger()
    await page.waitForTimeout(800)
    await expect(tooltip(page, 'Refresh the data')).toBeHidden()
    await release()
  })

  test('restore the styles of the activator after a hold', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    const status = component.getByTestId('status')
    const release = await press(page, status)
    await expect(status).toHaveCSS('user-select', 'none')
    await expect(tooltip(page, 'Last updated')).toBeVisible()
    await release()
    await expect(status).not.toHaveAttribute('style', /select|callout/)
  })

  test('still click on a tap', async ({ mount, page }) => {
    const component = await mount(story)
    await tap(page, component.getByRole('button', { name: 'Refresh' }))
    await expect(component.getByTestId('clicks')).toHaveText('1')
    await expect(tooltip(page, 'Refresh the data')).toBeHidden()
  })
})

test('tooltips still open on hover with a mouse', async ({ mount, page }) => {
  const component = await mount(story)
  await component.getByRole('button', { name: 'Refresh' }).hover()
  await expect(tooltip(page, 'Refresh the data')).toBeVisible()
})
