import { test, expect, type Locator, type Page } from '@playwright/test'

// The flag tooltip and the placeholders of the table without a mouse (#2461)

const story = 'table/TimeSeriesTable/Benchmark200Rows'

function cell(component: Locator, row: number, series = 0) {
  return component
    .locator('tbody tr[data-row-id]')
    .nth(row)
    .locator(`td[data-column-id="benchmark-series-${series}"]`)
}

function tooltip(page: Page) {
  return page.getByRole('tooltip').filter({ hasText: /Row \d+, series \d/ })
}

/** A real finger, with the emulated mouse events the browser sends after a tap */
async function touch(page: Page, locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Element has no bounding box')
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [start],
  })
  return {
    move: (dy: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: start.x, y: start.y + dy }],
      }),
    release: async () => {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
      await cdp.detach()
    },
  }
}

test.describe('time series table with a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('opens the flag tooltip on a long press until the next touch', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    const target = cell(component, 3)
    const finger = await touch(page, target)
    await expect(tooltip(page)).toBeVisible()
    await expect(tooltip(page)).toContainText('Reliable')
    await finger.release()
    await expect(tooltip(page)).toBeVisible()

    // The same cell: the tap must not open it again
    await target.tap()
    await page.waitForTimeout(300)
    await expect(tooltip(page)).toBeHidden()
  })

  test('does not open on a tap', async ({ mount, page }) => {
    const component = await mount(story)
    await cell(component, 3).locator('.value').tap()
    await page.waitForTimeout(700)
    await expect(tooltip(page)).toBeHidden()
  })

  test('scrolls without opening the tooltip', async ({ mount, page }) => {
    const component = await mount(story)
    const viewport = component.locator('.ui-table__viewport')
    const before = await viewport.evaluate((element) => element.scrollTop)
    const finger = await touch(page, cell(component, 8))
    for (const dy of [-20, -60, -120]) await finger.move(dy)
    await page.waitForTimeout(700)
    await expect(tooltip(page)).toBeHidden()
    await finger.release()
    await expect
      .poll(() => viewport.evaluate((element) => element.scrollTop))
      .toBeGreaterThan(before)
  })

  test('closes the tooltip when the table scrolls', async ({ mount, page }) => {
    const component = await mount(story)
    const finger = await touch(page, cell(component, 3))
    await expect(tooltip(page)).toBeVisible()
    await finger.release()
    await component
      .locator('.ui-table__viewport')
      .evaluate((element) => (element.scrollTop += 400))
    await expect(tooltip(page)).toBeHidden()
  })

  test('keeps row selection on a tap and off a long press', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    await component
      .getByRole('button', { name: 'Edit Editable series 1' })
      .tap()
    const readOnly = cell(component, 3, 1)
    const selected = component.locator('tbody tr[aria-selected="true"]')

    const finger = await touch(page, readOnly)
    await expect(tooltip(page)).toBeVisible()
    await finger.release()
    await page.waitForTimeout(300)
    await expect(selected).toHaveCount(0)

    await readOnly.tap()
    await expect(selected).toHaveCount(1)
    await expect(tooltip(page)).toBeHidden()

    // The fields of an edited cell keep their own long press
    const field = await touch(
      page,
      cell(component, 3, 0).getByPlaceholder('value'),
    )
    await page.waitForTimeout(700)
    await expect(tooltip(page)).toBeHidden()
    await field.release()
  })

  test('shows the placeholders of an empty editable cell', async ({
    mount,
  }) => {
    const component = await mount(story)
    await component
      .getByRole('button', { name: 'Edit Editable series 1' })
      .tap()
    for (const name of ['value', 'comment']) {
      const input = cell(component, 3).getByPlaceholder(name)
      await input.fill('')
      await input.blur()
      const style = await input.evaluate((element) => {
        const { opacity, color } = getComputedStyle(element, '::placeholder')
        const probe = document.createElement('span')
        probe.style.color = 'var(--ui-muted)'
        element.parentElement!.append(probe)
        const muted = getComputedStyle(probe).color
        probe.remove()
        return {
          shown: element.matches(':placeholder-shown:not(:focus, :hover)'),
          opacity,
          muted: color === muted,
        }
      })
      expect(style).toEqual({ shown: true, opacity: '1', muted: true })
    }
  })
})

test.describe('time series table flag tooltip', () => {
  test('opens on hover at once and closes on leave', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    await cell(component, 3).locator('.value').hover()
    await expect(tooltip(page)).toBeVisible()
    const first = await tooltip(page).textContent()

    await cell(component, 5).locator('.value').hover()
    await expect(tooltip(page)).toBeVisible()
    await expect(tooltip(page)).not.toHaveText(first ?? '')

    await component.locator('td[data-column-id="date"]').first().hover()
    await expect(tooltip(page)).toBeHidden()
  })

  test('follows the focused cell and closes on Escape', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    const date = component.locator('td[data-column-id="date"]').first()
    await date.focus()
    await page.keyboard.press('ArrowRight')
    await expect(cell(component, 0)).toBeFocused()
    await expect(tooltip(page)).toBeVisible()
    await expect(cell(component, 0)).toHaveAccessibleDescription(
      /Reliable.*Row \d+, series 1/,
    )

    await page.keyboard.press('ArrowRight')
    await expect(tooltip(page)).toContainText('series 2')
    await expect(cell(component, 0)).not.toHaveAttribute('aria-describedby')

    await page.keyboard.press('Escape')
    await expect(tooltip(page)).toBeHidden()
    await expect(cell(component, 0, 1)).toBeFocused()

    await page.keyboard.press('ArrowLeft')
    await expect(tooltip(page)).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await expect(tooltip(page)).toBeHidden()
    await expect(component.locator('tbody [tabindex="0"]')).toHaveCount(1)
  })
})
