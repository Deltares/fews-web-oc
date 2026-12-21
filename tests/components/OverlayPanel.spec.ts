import { test, expect } from '@playwright/test'
test('keyboard preview, cancellation and reversed map order', async ({
  mount,
}) => {
  const panel = await mount('wms/panel/OverlayPanel/Layers')
  const handle = panel.getByRole('button', { name: 'Reorder Water' })
  const order = panel.locator('output')
  await handle.press('Space')
  await handle.press('ArrowDown')
  await expect(panel.locator('li').first()).toContainText('Roads')
  await expect(order).toHaveText('grid,Roads,Water')
  await handle.press('Escape')
  await expect(panel.locator('li').first()).toContainText('Water')
  await handle.press('Space')
  await handle.press('End')
  await handle.press('Space')
  await expect(order).toHaveText('Water,grid,Roads')
  await expect(handle).toBeFocused()
})
for (const input of ['mouse', 'touch']) {
  test(input + ' drag from the handle', async ({ mount, page }) => {
    const panel = await mount('wms/panel/OverlayPanel/Layers')
    const box = (await panel
      .getByRole('button', { name: 'Reorder Water' })
      .boundingBox())!
    const last = (await panel.locator('li').last().boundingBox())!
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2,
      end = last.y + last.height - 2
    if (input === 'mouse') {
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x, end, { steps: 10 })
      await page.mouse.up()
    } else {
      const session = await page.context().newCDPSession(page)
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y }],
      })
      for (let i = 1; i <= 10; i++)
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x, y: y + ((end - y) * i) / 10 }],
        })
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
    }
    await expect(panel.locator('output')).toHaveText('Water,grid,Roads')
  })
}

test('layer controls operate independently of the drag handle', async ({
  mount,
}) => {
  const panel = await mount('wms/panel/OverlayPanel/Layers')
  const row = panel.locator('li').first()
  const checkbox = row.getByRole('checkbox')
  await checkbox.click()
  await expect(checkbox).not.toBeChecked()
  await checkbox.click()
  const slider = row.getByRole('slider')
  await slider.press('ArrowLeft')
  await expect(slider).toHaveValue('0.9')
  await expect(panel.locator('output')).toHaveText('grid,Roads,Water')
})

test('a drag held near the edge scrolls the list', async ({ mount, page }) => {
  const panel = await mount('wms/panel/OverlayPanel/ScrollingLayers')
  const scroller = panel.getByTestId('scroller')
  const frame = (await scroller.boundingBox())!
  const box = (await panel
    .getByRole('button', { name: 'Reorder Layer 12' })
    .boundingBox())!
  const x = box.x + box.width / 2
  await page.mouse.move(x, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, frame.y + frame.height - 4, { steps: 10 })
  await expect
    .poll(() => scroller.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)
  await page.mouse.up()
  await expect(panel.locator('output')).not.toHaveText(/Layer 12$/)
})
