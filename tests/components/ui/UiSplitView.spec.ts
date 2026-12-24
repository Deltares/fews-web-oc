import { test, expect, type Locator, type Page } from '@playwright/test'
import { expectNoViolations } from '../axe'

const story = 'ui/layout/UiSplitView/SidePanel'

const widthOf = async (component: Locator, name: string) =>
  (await component.getByTestId(name).boundingBox())!.width

async function startDrag(page: Page, handle: Locator, by: number) {
  const box = (await handle.boundingBox())!
  const y = box.y + 40
  await page.mouse.move(box.x, y)
  await page.mouse.down()
  await page.mouse.move(box.x + by, y, { steps: 10 })
}

test.describe('UiSplitView', () => {
  test.beforeEach(({ page }) =>
    page.setViewportSize({ width: 1000, height: 600 }),
  )

  test('dragging resizes the side and reports the size once, at the end', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    const handle = component.getByRole('separator', {
      name: 'Resize side panel',
    })
    // Exact: the handle takes 1px of the split, not of the side
    expect(await widthOf(component, 'side')).toBeCloseTo(300, 1)

    await startDrag(page, handle, -100)
    await expect.poll(() => widthOf(component, 'side')).toBeGreaterThan(395)
    await expect(component.getByTestId('size')).toHaveText('null')
    await page.mouse.up()
    await expect(component.getByTestId('size')).toHaveText(/^(399|40[01])$/)
    expect(await widthOf(component, 'side')).toBeCloseTo(400, -1)
  })

  test('the panes do not render again during a drag', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/layout/UiSplitViewTemplate/default')
    const updates = () =>
      page.evaluate(() => (globalThis as { paneUpdates?: number }).paneUpdates)
    const before = await updates()
    expect(before).toBeDefined()
    await startDrag(page, component.getByRole('separator'), -100)
    await expect.poll(() => widthOf(component, 'side')).toBeGreaterThan(395)
    expect(await updates()).toBe(before)
    await page.mouse.up()
  })

  test('Escape cancels a drag', async ({ mount, page }) => {
    const component = await mount(story)
    await startDrag(page, component.getByRole('separator'), -100)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await expect.poll(() => widthOf(component, 'side')).toBeLessThanOrEqual(301)
    await expect(component.getByTestId('size')).toHaveText('null')
  })

  test('Escape goes back to the width in px after the window changed', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    await startDrag(page, component.getByRole('separator'), -100)
    await page.setViewportSize({ width: 800, height: 600 })
    await expect.poll(() => widthOf(component, 'main')).toBeLessThan(500)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await expect
      .poll(async () => Math.abs((await widthOf(component, 'side')) - 300))
      .toBeLessThan(0.5)
    await expect(component.getByTestId('size')).toHaveText('null')
  })

  for (const button of ['Close panel', 'Maximize']) {
    test(`${button} during a drag keeps the stored size`, async ({
      mount,
      page,
    }) => {
      const component = await mount(story, { stored: 420 })
      await startDrag(page, component.getByRole('separator'), -100)
      await component
        .getByRole('button', { name: button })
        .evaluate((element: HTMLElement) => element.click())
      await expect(component.getByRole('separator')).toHaveCount(0)
      await page.mouse.up()
      // The library can report the end of the drag up to 100 ms later
      await page.waitForTimeout(200)
      await expect(component.getByTestId('size')).toHaveText('420')
    })
  }

  test('a closed side is inert', async ({ mount }) => {
    const component = await mount(story)
    const panel = component.locator('[data-slot="resizable-panel"]').last()
    await expect(panel).not.toHaveAttribute('inert')
    await component.getByRole('button', { name: 'Close panel' }).click()
    await expect(panel).toHaveAttribute('inert')
    await component.getByRole('button', { name: 'Open panel' }).click()
    await expect(panel).not.toHaveAttribute('inert')
  })

  test('keeps the least width of both panes', async ({ mount, page }) => {
    const component = await mount(story)
    const handle = component.getByRole('separator')
    await startDrag(page, handle, -900)
    await page.mouse.up()
    expect(await widthOf(component, 'main')).toBeCloseTo(200, -1)
    await startDrag(page, handle, 900)
    await page.mouse.up()
    expect(await widthOf(component, 'side')).toBeCloseTo(150, -1)
  })

  test('a stored size leaves the preferred room, if there is any', async ({
    mount,
    page,
  }) => {
    const component = await mount(story, { stored: 600, preferredMain: 700 })
    await expect.poll(() => widthOf(component, 'main')).toBeCloseTo(700, 0)
    await expect(component.getByTestId('size')).toHaveText('600')

    // No room for 700px and the least width of the side
    await page.setViewportSize({ width: 800, height: 600 })
    await expect.poll(() => widthOf(component, 'main')).toBeLessThan(250)
  })

  test('the keyboard resizes and a double-click resets', async ({
    mount,
    page,
  }) => {
    const component = await mount(story)
    const handle = component.getByRole('separator')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(handle).toBeFocused()
    await page.keyboard.press('Shift+ArrowLeft')
    await expect.poll(() => widthOf(component, 'side')).toBeGreaterThan(380)
    await expect(component.getByTestId('size')).not.toHaveText('null')

    const box = (await handle.boundingBox())!
    await page.mouse.dblclick(box.x, box.y + 40)
    await expect(component.getByTestId('size')).toHaveText('null')
    await expect.poll(() => widthOf(component, 'side')).toBeLessThan(302)
  })

  test('a double-click goes to the default, not to the stored size', async ({
    mount,
    page,
  }) => {
    const component = await mount(story, { stored: 420 })
    expect(await widthOf(component, 'side')).toBeCloseTo(420, -1)
    const box = (await component.getByRole('separator').boundingBox())!
    await page.mouse.dblclick(box.x, box.y + 40)
    await expect.poll(() => widthOf(component, 'side')).toBeLessThan(302)
  })

  test('px keeps the width when the window changes, % the share', async ({
    mount,
    page,
  }) => {
    let component = await mount(story)
    await page.setViewportSize({ width: 800, height: 600 })
    await expect
      .poll(async () => Math.round(await widthOf(component, 'side')))
      .toBeGreaterThanOrEqual(299)
    expect(await widthOf(component, 'side')).toBeLessThanOrEqual(301)

    component = await mount(story, { unit: '%', defaultSize: 50 })
    await page.setViewportSize({ width: 1000, height: 600 })
    await expect
      .poll(async () =>
        Math.abs(
          (await widthOf(component, 'side')) -
            (await widthOf(component, 'main')),
        ),
      )
      .toBeLessThan(2)
  })

  test('closing and maximizing keep the size', async ({ mount }) => {
    const component = await mount(story, { stored: 420 })
    const handle = component.getByRole('separator')

    await component.getByRole('button', { name: 'Close panel' }).click()
    await expect(handle).toHaveCount(0)
    expect(await widthOf(component, 'main')).toBeGreaterThan(900)
    await component.getByRole('button', { name: 'Open panel' }).click()
    await expect(handle).toBeVisible()
    expect(await widthOf(component, 'side')).toBeCloseTo(420, -1)

    await component.getByRole('button', { name: 'Maximize' }).click()
    await expect(component.getByTestId('main')).toBeHidden()
    expect(await widthOf(component, 'side')).toBeGreaterThan(900)
    await component.getByRole('button', { name: 'Restore' }).click()
    await expect(component.getByTestId('main')).toBeVisible()
    expect(await widthOf(component, 'side')).toBeCloseTo(420, -1)
  })

  test('has no accessibility violations', async ({ mount, page }) => {
    await mount('ui/layout/UiSplitView/Matrix')
    await expectNoViolations(page)
  })
})
