import { test, expect, type Locator, type Page } from '@playwright/test'
import { PRESET_NAMES } from '../../src/services/usePreset/presets'
import { analyze, formatViolations } from './axe'

const story = 'logdisplay/LogLevelFilter/SidePanel'
const newest = 'Newest: import of rainfall is late'
const oldest = 'Oldest: start of the shift'

const filterOf = (page: Page, name = 'Log levels') =>
  page.getByRole('group', { name })

const listOf = (page: Page) => page.locator('[data-name="ui-virtual-list"]')

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not visible')
  return box
}

async function expectWithin(inner: Locator, outer: Locator) {
  const [a, b] = [await boxOf(inner), await boxOf(outer)]
  expect(a.y).toBeGreaterThanOrEqual(b.y - 0.5)
  expect(a.y + a.height).toBeLessThanOrEqual(b.y + b.height + 0.5)
}

/** The number of lines the buttons are on, and that none of them is cut off */
async function linesOf(filter: Locator) {
  return filter.evaluate((element) => {
    const { left, right } = element.getBoundingClientRect()
    const buttons = [...element.querySelectorAll('button')]
    for (const button of buttons) {
      const box = button.getBoundingClientRect()
      if (box.left < left - 0.5 || box.right > right + 0.5) {
        throw new Error(`Outside the row: ${button.textContent}`)
      }
      if (button.scrollWidth > button.clientWidth) {
        throw new Error(`Cut off: ${button.textContent}`)
      }
    }
    return new Set(buttons.map((b) => b.getBoundingClientRect().top)).size
  })
}

test('the filters stay above the messages', async ({ mount, page }) => {
  await mount(story)
  const filter = filterOf(page)
  const list = listOf(page)
  const first = page.getByText(newest)
  const last = page.getByText(oldest)
  await expect(first).toBeVisible()

  const row = await boxOf(filter)
  const search = await boxOf(page.getByRole('button', { name: 'Search' }))
  expect(row.y).toBeGreaterThanOrEqual(search.y + search.height)
  expect(row.y + row.height).toBeLessThanOrEqual((await boxOf(list)).y)
  await expectWithin(first, list)

  await list.evaluate((element) => (element.scrollTop = element.scrollHeight))
  await expect(last).toBeVisible()
  // The rows are measured while scrolling, so the end can move once
  await list.evaluate((element) => (element.scrollTop = element.scrollHeight))
  await expectWithin(page.locator('.log-message-card').last(), list)

  // Also after the time it took to fade the filters out
  await page.waitForTimeout(1500)
  await expect(filter).toHaveCSS('opacity', '1')
  expect((await boxOf(filter)).y).toBe(row.y)

  await page.getByRole('button', { name: 'Search' }).click()
  const field = page.getByRole('textbox', { name: 'Search logs' })
  const input = await boxOf(field)
  expect((await boxOf(filter)).y).toBeGreaterThanOrEqual(input.y + input.height)
})

test('levels are toggled by mouse and keyboard', async ({ mount, page }) => {
  await mount(story)
  const filter = filterOf(page)
  const warning = filter.getByRole('button', { name: 'Warning' })
  const error = filter.getByRole('button', { name: 'Error' })
  await expect(filter.getByRole('button', { pressed: true })).toHaveCount(4)

  await warning.click()
  await expect(warning).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByText(newest)).toHaveCount(0)

  // One tab stop, arrows go on to the next pair
  await page.keyboard.press('ArrowRight')
  await expect(error).toBeFocused()
  await page.keyboard.press('Space')
  await expect(error).toHaveAttribute('aria-pressed', 'false')
})

test('the icons of the messages are named by their level', async ({
  mount,
  page,
}) => {
  await mount(story)
  const card = (text: string) =>
    page.locator('.log-message-card', { hasText: text })
  await expect(card(newest).getByRole('img', { name: 'Warning' })).toBeVisible()
  const critical = card('Pumping station').getByRole('img', {
    name: 'Critical',
  })
  await expect(critical).toHaveClass(/mdi-alert-rhombus(?!-)/)
  const acknowledged = card('Dike watch').getByRole('img', { name: 'Critical' })
  await expect(acknowledged).toHaveClass(/mdi-alert-rhombus-outline/)
  await expect(
    filterOf(page)
      .getByRole('button', { name: 'Critical' })
      .locator('[data-name="ui-icon"]'),
  ).toHaveClass(/mdi-alert-rhombus/)
})

for (const { width, locale, name, lines } of [
  { width: 400, locale: 'en-GB', name: 'Log levels', lines: 1 },
  { width: 400, locale: 'de', name: 'Nachrichtenstufen', lines: 1 },
  { width: 280, locale: 'en-GB', name: 'Log levels', lines: 2 },
  { width: 280, locale: 'de', name: 'Nachrichtenstufen', lines: 2 },
]) {
  test(`fits a panel of ${width}px in ${locale}`, async ({ mount, page }) => {
    await mount(story, { width, locale })
    const filter = filterOf(page, name)
    await expect(filter).toBeVisible()
    await expect.poll(() => linesOf(filter)).toBe(lines)
  })
}

for (const locale of ['en-GB', 'de']) {
  test(`fits a phone of 390px in ${locale}`, async ({ mount, page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    // The frame of the story has 16px on each side; the app has none
    await mount(story, { width: 358, locale, density: 'touch' })
    const filter = filterOf(
      page,
      locale === 'de' ? 'Nachrichtenstufen' : 'Log levels',
    )
    await expect(filter).toBeVisible()
    await expect.poll(() => linesOf(filter)).toBeLessThanOrEqual(2)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390)
  })
}

/**
 * The lowest contrast of the text and of the icons with what is behind them,
 * of all buttons in the filter.
 */
function contrastOf(filter: Locator) {
  return filter.evaluate((element) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    // Paints the colours over each other, so translucent ones are mixed
    const paint = (colors: string[]) => {
      context.clearRect(0, 0, 1, 1)
      for (const color of colors) {
        context.fillStyle = color
        context.fillRect(0, 0, 1, 1)
      }
      return context.getImageData(0, 0, 1, 1).data
    }
    const luminance = (data: Uint8ClampedArray) => {
      const [r, g, b] = [0, 1, 2].map((i) => {
        const c = data[i] / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const ratio = (backgrounds: string[], color: string) => {
      const [a, b] = [paint(backgrounds), paint([...backgrounds, color])]
        .map(luminance)
        .sort((x, y) => y - x)
      return (a + 0.05) / (b + 0.05)
    }
    const backgroundsOf = (node: Element | null): string[] =>
      node
        ? [
            ...backgroundsOf(node.parentElement),
            getComputedStyle(node).backgroundColor,
          ]
        : []
    let text = 21
    let icon = 21
    let border = 21
    for (const button of element.querySelectorAll('button')) {
      const backgrounds = backgroundsOf(button)
      const style = getComputedStyle(button)
      text = Math.min(text, ratio(backgrounds, style.color))
      const glyph = button.querySelector('i')!
      icon = Math.min(icon, ratio(backgrounds, getComputedStyle(glyph).color))
      if (button.getAttribute('aria-pressed') === 'true') {
        const around = backgroundsOf(button.parentElement)
        border = Math.min(border, ratio(around, style.borderTopColor))
      }
    }
    return { text, icon, border }
  })
}

// Every preset of src/services/usePreset; `material` is the default of ui.css
const presets = [
  'material',
  ...PRESET_NAMES.filter((name) => name !== 'material'),
]

for (const preset of presets) {
  test(`readable with the ${preset} preset`, async ({ mount, page }) => {
    const filter = filterOf(page)
    const low: string[] = []

    for (const theme of ['light', 'dark']) {
      await mount(story, { preset, theme })
      await expect(filter).toBeVisible()
      for (const pressed of [true, false]) {
        const buttons = filter.getByRole('button')
        for (const button of await buttons.all()) {
          if ((await button.getAttribute('aria-pressed')) !== String(pressed)) {
            await button.click()
          }
        }
        // Without the pointer on a button, which would tint it
        await page.mouse.move(0, 0)
        // Colours halfway a transition are not the real ones
        await page.waitForFunction(() =>
          document.getAnimations().every((a) => a.playState !== 'running'),
        )
        const result = await contrastOf(filter)
        if (result.text < 4.5 || result.icon < 3 || result.border < 3) {
          low.push(`${theme} ${pressed}: ${JSON.stringify(result)}`)
        }
        const borders = await buttons.evaluateAll((all) =>
          all.map((b) => getComputedStyle(b).borderTopColor),
        )
        // Selected shows without colour: only then there is a border
        for (const color of borders) {
          expect(color === 'rgba(0, 0, 0, 0)', theme).toBe(!pressed)
        }
      }
    }
    expect(low).toEqual([])
  })
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`shows what is selected in forced colours, ${colorScheme}`, async ({
    mount,
    page,
  }) => {
    await page.emulateMedia({ forcedColors: 'active', colorScheme })
    await mount(story, { theme: colorScheme })
    const filter = filterOf(page)
    const warning = filter.getByRole('button', { name: 'Warning' })
    const error = filter.getByRole('button', { name: 'Error' })
    await warning.click()
    await expect(warning).toHaveAttribute('aria-pressed', 'false')
    await page.mouse.move(0, 0)

    const looksOf = (button: Locator) =>
      button.evaluate((element) => ({
        background: getComputedStyle(element).backgroundColor,
        text: getComputedStyle(element).color,
        icon: getComputedStyle(element.querySelector('i')!).color,
      }))
    // Colours change with a transition
    await expect
      .poll(async () => {
        const [on, off] = [await looksOf(error), await looksOf(warning)]
        return on.background !== off.background && on.text !== off.text
      })
      .toBe(true)
    const selected = await looksOf(error)
    expect(selected.icon).toBe(selected.text)
  })
}

for (const theme of ['light', 'dark']) {
  test(`has no axe violations in ${theme}`, async ({ mount, page }) => {
    await mount(story, { theme })
    await expect(filterOf(page)).toBeVisible()
    const violations = await analyze(page, '[role="group"]')
    expect(violations, formatViolations(violations)).toEqual([])
  })
}
