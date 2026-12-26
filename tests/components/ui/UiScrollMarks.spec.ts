import { test, expect, type Locator } from '@playwright/test'

const marksOf = (component: Locator) =>
  component.getByRole('navigation', { name: 'Jump to section' })
const labelOf = (component: Locator) =>
  component.locator('[data-name="ui-scroll-marks-label"]')
const scrollerOf = (component: Locator) =>
  component.locator('[data-name="ui-virtual-list"]')

test('hover shows the label, a press scrolls there', async ({ mount }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  const mark = marksOf(component).getByRole('button', { name: 'D ·' })
  await expect(marksOf(component).locator('[data-mark]')).toHaveCount(5)
  await expect(labelOf(component)).toBeHidden()
  await mark.hover()
  await expect(labelOf(component)).toHaveText('D60 items')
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

test('the marks are grouped in the margin, halfway the height', async ({
  mount,
}) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  const marks = marksOf(component).locator('[data-mark]')
  await expect(marks).toHaveCount(5)
  const list = (await scrollerOf(component).boundingBox())!
  const first = (await marks.first().boundingBox())!
  const last = (await marks.last().boundingBox())!
  expect(first.x).toBeCloseTo(list.x, 0)
  expect(last.y - first.y).toBe(4 * 8)
  expect((first.y + last.y + last.height) / 2).toBeCloseTo(
    list.y + list.height / 2,
    0,
  )
  // The rows start after the marks
  const row = scrollerOf(component).locator('[data-index="1"]')
  expect((await row.boundingBox())!.x).toBeGreaterThanOrEqual(
    first.x + first.width,
  )
})

test('a mark grows on hover, with the two on either side', async ({
  mount,
}) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Many')
  const marks = marksOf(component).locator('[data-mark]')
  const widths = () =>
    marks
      .locator('span')
      .evaluateAll((lines) =>
        lines.slice(7, 14).map((line) => line.getBoundingClientRect().width),
      )
  await expect.poll(widths).toEqual([8, 8, 8, 8, 8, 8, 8])
  await marks.nth(10).hover()
  await expect.poll(widths).toEqual([8, 10, 14, 20, 14, 10, 8])
})

test('buttons to the previous and next section show on hover', async ({
  mount,
}) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  const next = marksOf(component).getByRole('button', { name: /^Next/ })
  const previous = marksOf(component).getByRole('button', { name: /^Previous/ })
  const currentMark = marksOf(component).locator('[aria-current]')
  // Nothing before the first
  await expect(previous).toHaveCount(0)
  await expect(next).toHaveCSS('opacity', '0')
  await next.hover()
  await expect(next).toHaveCSS('opacity', '1')
  await expect(labelOf(component)).toHaveText('Next: B10 items')
  await next.click()
  await expect(currentMark).toHaveAttribute('aria-label', 'B · 10 items')
  await expect(labelOf(component)).toHaveText('Next: D60 items')
  await next.click()
  await expect(currentMark).toHaveAttribute('aria-label', 'D · 60 items')
  await previous.hover()
  await expect(labelOf(component)).toHaveText('Previous: B10 items')
  await previous.click()
  await expect(currentMark).toHaveAttribute('aria-label', 'B · 10 items')
  // Nothing to scroll to at the end
  await marksOf(component).getByRole('button', { name: 'Z ·' }).click()
  await expect(next).toHaveCount(0)
})

test('the arrows are as wide as the marks and in line with them', async ({
  mount,
}) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  const nav = marksOf(component)
  const line = (await nav.locator('[data-mark] span').first().boundingBox())!
  const icons = nav.locator('.mdi')
  await expect(icons).toHaveCount(2)
  for (const icon of await icons.all()) {
    // The arrow is the middle half of its icon
    const box = (await icon.boundingBox())!
    expect(box.width / 2).toBe(line.width)
    expect(box.x + box.width / 4).toBe(line.x)
  }
})

test('one tab stop, arrow keys move, Enter scrolls', async ({
  mount,
  page,
}) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  const button = (name: string) =>
    marksOf(component).locator(`[data-mark][aria-label^="${name} ·"]`)
  await expect(marksOf(component).locator('[tabindex="0"]')).toHaveCount(1)
  await button('B').focus()
  await page.keyboard.press('ArrowDown')
  await expect(button('D')).toBeFocused()
  await expect(labelOf(component)).toHaveText('D60 items')
  await page.keyboard.press('Enter')
  await expect(
    scrollerOf(component).getByText('D', { exact: true }),
  ).toBeInViewport()
  await page.keyboard.press('Tab')
  await expect(labelOf(component)).toBeHidden()
})

test('the wheel over a mark scrolls the list', async ({ mount, page }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  await marksOf(component).getByRole('button', { name: 'B ·' }).hover()
  await page.mouse.wheel(0, 300)
  await expect
    .poll(() => scrollerOf(component).evaluate((el) => el.scrollTop))
    .toBeGreaterThan(200)
})

test('leaves out marks without room, and all without a scrollbar', async ({
  mount,
}) => {
  const many = await mount('ui/scroll-marks/UiScrollMarks/Many')
  await expect(marksOf(many).locator('[data-mark]').first()).toBeVisible()
  expect(await marksOf(many).locator('[data-mark]').count()).toBe(43)
  const short = await mount('ui/scroll-marks/UiScrollMarks/Short')
  await expect(short.getByText('B', { exact: true })).toBeVisible()
  await expect(marksOf(short)).toHaveCount(0)
})

test('a mark is neutral unless its section has a colour', async ({ mount }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  const line = (name: string) =>
    marksOf(component)
      .locator(`[data-mark][aria-label^="${name} ·"]`)
      .locator('span')
  await expect(line('B')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.6)')
  await expect(line('K')).toHaveCSS('background-color', 'rgb(176, 0, 32)')
})

test('keeps the focus on a mark while others move', async ({ mount, page }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Many')
  const mark = marksOf(component).locator('[data-mark]').nth(9)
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
    await expect(marksOf(component).locator('[data-mark]')).toHaveCount(5)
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

test('the marks of the sections in view stand out', async ({ mount }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  const marks = marksOf(component)
  const inView = () =>
    marks
      .locator('[data-in-view]')
      .evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')![0]))
  await expect.poll(inView).toEqual(['A'])
  const line = marks.locator('[data-mark] span')
  await expect(line.nth(0)).toHaveCSS('opacity', '1')
  await expect(line.nth(3)).toHaveCSS('opacity', '0.4')
  await marks.getByRole('button', { name: 'B ·' }).click()
  await expect.poll(inView).toEqual(['B', 'D'])
  await expect(marks.locator('[aria-current]')).toHaveAttribute(
    'aria-label',
    'B · 10 items',
  )
})

test('points out the row of a jump', async ({ mount }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Letters')
  await marksOf(component).getByRole('button', { name: 'Z ·' }).click()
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
      .getByRole('button', { name: 'D ·' })
      .boundingBox())!
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    expect(await scroller.evaluate((el) => el.scrollTop)).toBe(0)

    await scroller.evaluate((el) => el.scrollTo(0, 2500))
    await expect(name).toHaveText('D')
    await expect(name).toHaveCSS('opacity', '1')
    await expect(name).toHaveCSS('opacity', '0')
  })
})

test('a strong mark is longer and thicker, also at rest', async ({ mount }) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Strong')
  const line = (name: string) =>
    marksOf(component)
      .locator(`[data-mark][aria-label^="${name} ·"]`)
      .locator('span')
  await expect(line('Tuesday')).toHaveAttribute('data-strong', '')
  await expect(line('Monday')).toHaveCSS('width', '8px')
  await expect(line('Monday')).toHaveCSS('height', '2px')
  await expect(line('Tuesday')).toHaveCSS('width', '14px')
  await expect(line('Tuesday')).toHaveCSS('height', '4px')

  // The mark that is pointed at is still the longest
  await marksOf(component).locator('[data-mark]').first().hover()
  await expect(line('Monday')).toHaveCSS('width', '20px')
  await expect(line('Tuesday')).toHaveCSS('width', '14px')
  await marksOf(component).locator('[data-mark]').nth(1).hover()
  await expect(line('Tuesday')).toHaveCSS('width', '20px')
})

test('tells whether there are marks', async ({ mount }) => {
  const many = await mount('ui/scroll-marks/UiScrollMarks/Many')
  await expect(many.getByTestId('shown')).toHaveText('true')
  const short = await mount('ui/scroll-marks/UiScrollMarks/Short')
  await expect(short.getByText('B', { exact: true })).toBeVisible()
  await expect(short.getByTestId('shown')).toHaveText('false')
})

test('room at the top of the list without rows is no room for marks', async ({
  mount,
}) => {
  const component = await mount('ui/scroll-marks/UiScrollMarks/Inset')
  await expect(marksOf(component).locator('[data-mark]').first()).toBeVisible()
  // (400 - 120) px, less the two arrows of 24 px, in marks of 8 px
  expect(await marksOf(component).locator('[data-mark]').count()).toBe(28)
})
