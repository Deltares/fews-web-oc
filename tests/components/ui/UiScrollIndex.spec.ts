import { test, expect, type Locator } from '@playwright/test'

const strip = (component: Locator) =>
  component.getByRole('navigation', { name: 'Jump to section' })

test('a press jumps to the section and marks it', async ({ mount }) => {
  const component = await mount('ui/scroll-index/UiScrollIndex/Letters')
  const index = strip(component)
  await expect(index.getByRole('button')).toHaveCount(17)
  await expect(index.locator('[aria-current]')).toHaveText('A')
  await index.getByRole('button', { name: 'K' }).click()
  await expect(component.getByTestId('first')).toHaveText('78')
  await expect(index.locator('[aria-current]')).toHaveText('K')
  // Too short to reach the top of the list
  await index.getByRole('button', { name: 'Z' }).click()
  await expect(component.getByText('Z-dorp 12')).toBeInViewport()
  await expect(index.locator('[aria-current]')).toHaveText('Z')
})

test('the current section follows the scroll', async ({ mount }) => {
  const component = await mount('ui/scroll-index/UiScrollIndex/Letters')
  const list = component.getByRole('list', { name: 'Locations' })
  await list.evaluate((el) => el.parentElement!.scrollTo(0, 13 * 28 * 3))
  await expect(strip(component).locator('[aria-current]')).not.toHaveText('A')
  await list.evaluate((el) => el.parentElement!.scrollTo(0, 0))
  await expect(strip(component).locator('[aria-current]')).toHaveText('A')
})

test('one tab stop, arrow keys move, Enter jumps', async ({ mount, page }) => {
  const component = await mount('ui/scroll-index/UiScrollIndex/Letters')
  const index = strip(component)
  const button = (name: string) => index.getByRole('button', { name })
  await expect(index.locator('[tabindex="0"]')).toHaveText('A')
  await button('A').focus()
  await page.keyboard.press('ArrowDown')
  await expect(button('B')).toBeFocused()
  await expect(component.getByTestId('jumps')).toHaveText('')
  await page.keyboard.press('Enter')
  await expect(component.getByTestId('first')).toHaveText('13')
  await expect(button('B')).toBeFocused()
  await page.keyboard.press('End')
  await expect(button('Z')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(index.locator('[tabindex="0"]')).toHaveText('B')
})

test('leaves out sections that do not fit; a drag reaches them', async ({
  mount,
  page,
}) => {
  const component = await mount('ui/scroll-index/UiScrollIndex/Days')
  const index = strip(component)
  const buttons = index.getByRole('button')
  await expect(buttons).toHaveCount(10)
  const box = (await index.getByRole('list').boundingBox())!
  const x = box.x + box.width / 2
  await page.mouse.move(x, box.y + 5)
  await page.mouse.down()
  // The middle of day 32 of the 60
  await page.mouse.move(x, box.y + (31.5 / 60) * box.height, { steps: 5 })
  const bubble = index.locator('[data-name="ui-scroll-index-bubble"]')
  await expect(bubble).toHaveText('Thu, 29 Jan 2026')
  await expect(component.getByTestId('first')).toHaveText(String(31 * 4))
  // The current day is shown in place of the one of its slot
  await expect(index.locator('[aria-current]')).toHaveText('29 Jan')
  await page.mouse.move(x, box.y + box.height + 50)
  await expect(bubble).toHaveText('Thu, 1 Jan 2026')
  await page.mouse.up()
  await expect(bubble).toBeHidden()
  await expect(component.getByTestId('jumps')).toHaveText(/ 236$/)
  await expect(index.locator('[aria-current]')).toHaveText('1 Jan')
  // Other labels don't make the strip, and so the list, another width
  expect((await index.getByRole('list').boundingBox())!.width).toBe(box.width)
})
