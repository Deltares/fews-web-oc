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
  await expect(marksOf(component).getByRole('button')).toHaveCount(4)
  await expect(labelOf(component)).toBeHidden()
  await mark.hover()
  await expect(labelOf(component)).toHaveText('D · 60 items')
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
  await button('B').focus()
  await page.keyboard.press('ArrowDown')
  await expect(button('D')).toBeFocused()
  await expect(labelOf(component)).toHaveText('D · 60 items')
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
  await expect(line('B')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.6)')
  await expect(line('K')).toHaveCSS('background-color', 'rgb(176, 0, 32)')
})

test('keeps the focus on a mark while others move', async ({ mount, page }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Many')
  const mark = marksOf(component).getByRole('button').nth(9)
  const name = (await mark.getAttribute('aria-label'))!.split(' · ')[0]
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
      marksOf(component).getByRole('button', {
        name: `${name} · 3 items`,
        exact: true,
      }),
    ).toBeFocused()
  }
})

for (const target of ['list', 'mark']) {
  test(`a wheel over the ${target} ends a jump`, async ({ mount }) => {
    const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
    await expect(marksOf(component).getByRole('button')).toHaveCount(4)
    const [before, after] = await scrollerOf(component).evaluate(
      async (scroller, target) => {
        const frame = () => new Promise(requestAnimationFrame)
        const mark = document.querySelector<HTMLElement>(
          'button[aria-label^="K"]',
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

test('lies on the outer half of the scrollbar and grows on hover', async ({
  mount,
}) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  const mark = marksOf(component).getByRole('button', { name: 'D' })
  const line = mark.locator('span')
  const width = async () => (await line.boundingBox())!.width
  // Scrollbars take no width here: 12px is used
  expect((await mark.boundingBox())!.width).toBe(6)
  expect(await width()).toBe(6)
  await mark.hover()
  await expect.poll(width).toBe(12)
  await expect(line).toHaveCSS('height', '2px')
})

test('is faint until the list is used', async ({ mount, page }) => {
  await page.mouse.move(0, 0)
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  const line = marksOf(component).getByRole('button').first().locator('span')
  await expect(line).toHaveCSS('opacity', '0.5')
  await expect(line).toHaveCSS('height', '1px')
  await scrollerOf(component).hover()
  await expect(line).toHaveCSS('opacity', '1')
  await page.mouse.move(1000, 700)
  await expect(line).toHaveCSS('opacity', '0.5')
  await scrollerOf(component).evaluate((el) => el.scrollTo(0, 50))
  await expect(line).toHaveCSS('opacity', '1')
  await expect(line).toHaveCSS('opacity', '0.5')
})

test('marks the section at the top of the view', async ({ mount }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  const marks = marksOf(component)
  await expect(marks.getByRole('button')).toHaveCount(4)
  // At the top is A, which has no mark
  await expect(marks.locator('[aria-current]')).toHaveCount(0)
  await marks.getByRole('button', { name: 'D' }).click()
  await expect(marks.locator('[aria-current]')).toHaveAttribute(
    'aria-label',
    'D · 60 items',
  )
})

test('points out the row of a jump', async ({ mount }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  await marksOf(component).getByRole('button', { name: 'Z' }).click()
  const row = scrollerOf(component).locator('[data-index="134"]')
  await expect(row).toContainText('Z')
  await expect(row).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(row).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
})

test('when not all fit, those with a priority go first', async ({ mount }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Many')
  for (const day of ['Day 51', 'Day 101', 'Day 151']) {
    await expect(
      marksOf(component).getByRole('button', { name: `${day} ·` }),
    ).toBeVisible()
  }
})

test.describe('with a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('the marks only show; the section is named while scrolling', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
    const scroller = scrollerOf(component)
    const name = component.locator('[data-name="ui-scroll-marks-current"]')
    await expect(name).toHaveCSS('opacity', '0')

    const box = (await marksOf(component)
      .getByRole('button', { name: 'D' })
      .boundingBox())!
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    expect(await scroller.evaluate((el) => el.scrollTop)).toBe(0)

    await scroller.evaluate((el) => el.scrollTo(0, 2500))
    await expect(name).toHaveText('D')
    await expect(name).toHaveCSS('opacity', '1')
    await expect(name).toHaveCSS('opacity', '0')
  })
})
