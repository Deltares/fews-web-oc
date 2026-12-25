import { test, expect, type Locator } from '@playwright/test'

const marksOf = (component: Locator) =>
  component.getByRole('navigation', { name: 'Jump to section' })
const labelOf = (component: Locator) =>
  component.locator('[data-name="ui-scroll-marks-label"]')
const scrollerOf = (component: Locator) =>
  component.locator('[data-name="ui-virtual-list"]')

test('hover shows the label, a press scrolls there', async ({ mount }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  const mark = marksOf(component).getByRole('button', { name: 'D' })
  await expect(marksOf(component).getByRole('button')).toHaveCount(5)
  await expect(labelOf(component)).toBeHidden()
  await mark.hover()
  await expect(labelOf(component)).toHaveText('D')
  await mark.click()
  // The text is a few px below the top of its row
  const heading = scrollerOf(component).getByText('D', { exact: true })
  const top = (await scrollerOf(component).boundingBox())!.y
  await expect
    .poll(async () => Math.abs((await heading.boundingBox())!.y - top))
    .toBeLessThan(6)
  await scrollerOf(component).hover()
  await expect(labelOf(component)).toBeHidden()
})

test('the marks are where the sections are along the scrollbar', async ({
  mount,
}) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  const scroller = scrollerOf(component)
  const mark = marksOf(component).getByRole('button', { name: 'K' })
  await mark.click()
  await expect(scroller.getByText('K', { exact: true })).toBeInViewport()
  // The thumb starts at the mark
  await expect
    .poll(async () => {
      const box = (await scroller.boundingBox())!
      const line = (await mark.boundingBox())!
      const thumb = await scroller.evaluate(
        (el) => (el.scrollTop / el.scrollHeight) * el.clientHeight,
      )
      return Math.abs(line.y + line.height / 2 - box.y - thumb)
    })
    .toBeLessThan(2)
})

test('one tab stop, arrow keys move, Enter scrolls', async ({
  mount,
  page,
}) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  const button = (name: string) =>
    marksOf(component).getByRole('button', { name })
  await expect(marksOf(component).locator('[tabindex="0"]')).toHaveCount(1)
  await button('A').focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(button('D')).toBeFocused()
  await expect(labelOf(component)).toHaveText('D')
  await page.keyboard.press('Enter')
  await expect(
    scrollerOf(component).getByText('D', { exact: true }),
  ).toBeInViewport()
  await page.keyboard.press('Tab')
  await expect(labelOf(component)).toBeHidden()
})

test('the wheel over a mark scrolls the list', async ({ mount, page }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  await marksOf(component).getByRole('button', { name: 'B' }).hover()
  await page.mouse.wheel(0, 300)
  await expect
    .poll(() => scrollerOf(component).evaluate((el) => el.scrollTop))
    .toBeGreaterThan(200)
})

test('leaves out marks without room, and all without a scrollbar', async ({
  mount,
}) => {
  const many = await mount('ui/scroll-marks/UiScrollMarks/Many')
  await expect(marksOf(many).getByRole('button').first()).toBeVisible()
  expect(await marksOf(many).getByRole('button').count()).toBeLessThan(18)
  const short = await mount('ui/scroll-marks/UiScrollMarks/Short')
  await expect(short.getByText('B', { exact: true })).toBeVisible()
  await expect(marksOf(short)).toHaveCount(0)
})

test('a mark is neutral unless its section has a colour', async ({ mount }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  const line = (name: string) =>
    marksOf(component).getByRole('button', { name }).locator('span')
  await expect(line('A')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.6)')
  await expect(line('K')).toHaveCSS('background-color', 'rgb(176, 0, 32)')
})

test('keeps the focus on a mark while others move', async ({ mount, page }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Many')
  const mark = marksOf(component).getByRole('button').nth(9)
  const name = (await mark.getAttribute('aria-label'))!
  await mark.focus()
  await page.keyboard.press('Enter')
  await expect(
    scrollerOf(component).getByText(name, { exact: true }),
  ).toBeInViewport()
  // Another height leaves out other marks
  for (let height = 390; height >= 300; height -= 10) {
    await marksOf(component).evaluate((el, height) => {
      el.parentElement!.style.height = `${height}px`
      return new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      )
    }, height)
    await expect(
      marksOf(component).getByRole('button', { name, exact: true }),
    ).toBeFocused()
  }
})

for (const target of ['list', 'mark']) {
  test(`a wheel over the ${target} ends a jump`, async ({ mount }) => {
    const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
    await expect(marksOf(component).getByRole('button')).toHaveCount(5)
    const [before, after] = await scrollerOf(component).evaluate(
      async (scroller, target) => {
        const frame = () => new Promise(requestAnimationFrame)
        const mark = document.querySelector<HTMLElement>(
          'button[aria-label="K"]',
        )!
        mark.click()
        await frame()
        const wheel = new WheelEvent('wheel', { deltaY: -300, bubbles: true })
        if (target === 'mark') mark.dispatchEvent(wheel)
        else {
          scroller.dispatchEvent(wheel)
          scroller.scrollBy(0, -300)
        }
        const before = scroller.scrollTop
        for (let i = 0; i < 10; i++) await frame()
        return [before, scroller.scrollTop]
      },
      target,
    )
    expect(before).toBeGreaterThan(300)
    // Rows above that are measured may still move the view a little
    expect(Math.abs(after - before)).toBeLessThan(150)
  })
}
