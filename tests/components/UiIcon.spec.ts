import { test, expect, type Locator } from '@playwright/test'

// UiIcon (#2418): MDI webfont glyphs and FEWS resource icons

const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="red"/></svg>'

function icon(component: Locator, caption: string) {
  return component.getByTestId(caption).locator('[data-name="ui-icon"]')
}

async function size(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Element has no bounding box')
  return { width: box.width, height: box.height }
}

test.beforeEach(async ({ page }) => {
  await page.route('**/resources/icons/**', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: svg }),
  )
})

test('renders an MDI glyph with the webfont', async ({ mount }) => {
  const component = await mount('ui/icon/UiIcon/Icons')
  const marker = icon(component, 'mdi')
  await expect(marker).toHaveClass(/\bmdi mdi-map-marker\b/)
  const before = await marker.evaluate((el) => {
    const style = getComputedStyle(el, '::before')
    return { content: style.content, font: style.fontFamily }
  })
  expect(before.font).toContain('Material Design Icons')
  expect(before.content).not.toBe('none')
})

test('renders a resource icon as an image', async ({ mount }) => {
  const component = await mount('ui/icon/UiIcon/Icons')
  const img = icon(component, 'resource').locator('img')
  await expect(img).toHaveAttribute(
    'src',
    /\/rest\/fewspiservice\/v1\/resources\/icons\/spatial\.svg$/,
  )
  await expect(img).toHaveAttribute('alt', '')
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBeGreaterThan(0)
  expect(await size(img)).toEqual({ width: 20, height: 20 })
})

test('keeps the size of unknown and empty names', async ({ mount }) => {
  const component = await mount('ui/icon/UiIcon/Icons')
  for (const caption of ['unknown', 'empty']) {
    const empty = icon(component, caption)
    await expect(empty).toHaveAttribute('data-icon', 'none')
    expect(await size(empty)).toEqual({ width: 20, height: 20 })
  }
})

const densitySizes = {
  compact: { sm: 16, md: 20, lg: 24 },
  comfortable: { sm: 16, md: 20, lg: 24 },
  touch: { sm: 20, md: 24, lg: 28 },
}

for (const [density, expected] of Object.entries(densitySizes)) {
  test(`has the ${density} sizes`, async ({ mount }) => {
    const component = await mount('ui/icon/UiIcon/Icons', { density })
    for (const [name, px] of Object.entries(expected)) {
      expect(await size(icon(component, `size ${name}`))).toEqual({
        width: px,
        height: px,
      })
    }
    // Fixed sizes do not follow the density
    expect((await size(icon(component, 'size 16'))).height).toBe(16)
  })
}

test('takes a CSS length relative to the text', async ({ mount }) => {
  const component = await mount('ui/icon/UiIcon/Icons')
  // The story frame has the default 16px text
  expect(await size(icon(component, 'size 1.5em'))).toEqual({
    width: 24,
    height: 24,
  })
})

test('is decorative unless it has a label', async ({ mount }) => {
  const component = await mount('ui/icon/UiIcon/Icons')
  await expect(icon(component, 'decorative')).toHaveAttribute(
    'aria-hidden',
    'true',
  )
  const labelled = component.getByRole('img', { name: 'Information' })
  await expect(labelled).toHaveCount(1)
  await expect(labelled).not.toHaveAttribute('aria-hidden')
  // Only the labelled icon is in the accessibility tree
  await expect(component.getByRole('img')).toHaveCount(1)
})

test('draws in the text colour', async ({ mount }) => {
  for (const theme of ['light', 'dark']) {
    const component = await mount('ui/icon/UiIcon/CurrentColor', { theme })
    const text = component.getByTestId('text')
    const glyph = text.locator('[data-name="ui-icon"]')
    const [textColor, glyphColor] = await Promise.all([
      text.evaluate((el) => getComputedStyle(el).color),
      glyph.evaluate((el) => getComputedStyle(el, '::before').color),
    ])
    expect(glyphColor).toBe(textColor)
    expect(glyphColor).toBe(
      theme === 'light' ? 'rgb(176, 0, 32)' : 'rgb(207, 102, 121)',
    )
  }
})

test('maps colours to the theme tokens', async ({ mount }) => {
  const component = await mount('ui/icon/UiIcon/Icons', { theme: 'dark' })
  const colour = (caption: string) =>
    icon(component, caption).evaluate((el) => getComputedStyle(el).color)
  expect(await colour('primary')).toBe('rgb(33, 150, 243)')
  expect(await colour('error')).toBe('rgb(207, 102, 121)')
  expect(await colour('muted')).toBe('rgba(255, 255, 255, 0.7)')
})

test.describe('Vuetify bridge', () => {
  const story = 'ui/icon/UiIcon/VuetifyBridge'

  test('renders fews: icons in Vuetify props as UiIcon', async ({ mount }) => {
    const component = await mount(story)
    const listIcon = component
      .getByTestId('list-resource')
      .locator('[data-name="ui-icon"] img')
    await expect(listIcon).toHaveAttribute(
      'src',
      /\/resources\/icons\/spatial\.svg$/,
    )
    expect(await size(listIcon)).toEqual({ width: 24, height: 24 })
    // Images are not dimmed like the glyphs of a list item
    await expect(
      component.getByTestId('list-resource').locator('[data-name="ui-icon"]'),
    ).toHaveCSS('opacity', '1')
    const buttonIcon = component
      .getByRole('button', { name: 'Resource button' })
      .locator('[data-name="ui-icon"] img')
    await expect(buttonIcon).toHaveAttribute('src', /spatial\.svg$/)
  })

  test('dims and spaces UiIcon in list items like v-icon', async ({
    mount,
  }) => {
    const component = await mount(story)
    const ours = component.getByTestId('list-mdi')
    const reference = component.getByTestId('list-v-icon')
    const opacity = (item: Locator, selector: string) =>
      item.locator(selector).evaluate((el) => getComputedStyle(el).opacity)
    expect(await opacity(ours, '[data-name="ui-icon"]')).toBe(
      await opacity(reference, '.v-icon'),
    )
    const spacer = (item: Locator) =>
      item
        .locator('.v-list-item__spacer')
        .evaluate((el) => el.getBoundingClientRect().width)
    expect(await spacer(ours)).toBe(await spacer(reference))
    const titleLeft = (item: Locator) =>
      item
        .locator('.v-list-item-title')
        .evaluate((el) => el.getBoundingClientRect().left)
    expect(await titleLeft(ours)).toBe(await titleLeft(reference))
  })

  test('keeps the size of the alert close icon', async ({ mount }) => {
    const component = await mount(story)
    const ours = await size(
      component.getByTestId('alert').locator('[data-name="ui-icon"]'),
    )
    const reference = await size(
      component.getByTestId('alert-v-icon').locator('.v-icon'),
    )
    expect(ours).toEqual(reference)
  })
})
