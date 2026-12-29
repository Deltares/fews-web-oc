import { test, expect, type Locator } from '@playwright/test'

async function box(locator: Locator) {
  const b = await locator.boundingBox()
  if (!b) throw new Error('Element has no bounding box')
  return b
}

async function hitArea(locator: Locator) {
  return locator.evaluate((el) => {
    const style = getComputedStyle(el, '::before')
    return {
      width: parseFloat(style.width),
      height: parseFloat(style.height),
    }
  })
}

const css = (locator: Locator, property: string) =>
  locator.evaluate(
    (el, p) => getComputedStyle(el).getPropertyValue(p),
    property,
  )

// Painted colours, so tints and color-mix() count as they are drawn
async function contrast(locator: Locator) {
  return locator.evaluate((el) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const fills = (from: Element | null) => {
      const layers: string[] = []
      for (let e = from; e; e = e.parentElement) {
        layers.unshift(getComputedStyle(e).backgroundColor)
      }
      return layers
    }
    const paint = (layers: string[]) => {
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, 1, 1)
      for (const layer of layers) {
        ctx.fillStyle = layer
        ctx.fillRect(0, 0, 1, 1)
      }
      return Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3))
    }
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.map((v) => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const ratio = (a: number[], b: number[]) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
      return (hi + 0.05) / (lo + 0.05)
    }
    const own = fills(el)
    const background = paint(own)
    return {
      text: ratio(paint([...own, getComputedStyle(el).color]), background),
      fill: ratio(background, paint(fills(el.parentElement))),
    }
  })
}

test.describe('UiButton and UiIconButton', () => {
  const story = 'ui/button/UiButton/States'

  test('have the control sizes of the density', async ({ mount }) => {
    const compact = await mount(story, { density: 'compact' })
    const refresh = compact.getByRole('button', { name: 'Refresh filled' })
    expect(await box(refresh)).toMatchObject({ width: 32, height: 32 })
    const small = compact.getByRole('button', { name: 'Small filled' })
    expect((await box(small)).height).toBe(24)
    const close = compact.getByRole('button', { name: 'Close filled' })
    expect(await box(close)).toMatchObject({ width: 24, height: 24 })
    // A mouse needs no bigger hit area than the button itself
    const mouseArea = await hitArea(close)
    expect(mouseArea.width).toBeLessThanOrEqual(24)
    expect(mouseArea.height).toBeLessThanOrEqual(24)

    const touch = await mount(story, { density: 'touch' })
    expect(
      (await box(touch.getByRole('button', { name: 'Download filled' })))
        .height,
    ).toBe(44)
    const touchClose = touch.getByRole('button', { name: 'Close filled' })
    expect((await box(touchClose)).height).toBe(32)
    expect(await hitArea(touchClose)).toEqual({ width: 44, height: 44 })
  })

  test('have a readable tonal variant in both themes', async ({ mount }) => {
    for (const theme of ['light', 'dark']) {
      const component = await mount(story, { theme })
      for (const name of ['Download tonal', 'Active outlined']) {
        const button = component.getByRole('button', { name })
        expect(
          (await contrast(button)).text,
          `${name}, ${theme}`,
        ).toBeGreaterThanOrEqual(4.5)
      }
      const tonal = component.getByRole('button', { name: 'Download tonal' })
      expect(await css(tonal, 'background-color')).not.toBe('rgba(0, 0, 0, 0)')
    }
  })

  test('show icons and an icon-only button by its label', async ({ mount }) => {
    const component = await mount(story)
    const download = component.getByRole('button', {
      name: 'Download outlined',
    })
    await expect(download.locator('[data-name="ui-icon"]')).toHaveClass(
      /mdi-download/,
    )
    const refresh = component.getByRole('button', { name: 'Refresh text' })
    await expect(refresh).toHaveAttribute('data-name', 'ui-icon-button')
    await expect(refresh).toHaveAttribute('aria-label', 'Refresh text')
    await expect(refresh).toHaveAttribute('title', 'Refresh text')
  })

  test('are busy while loading and keep their name and size', async ({
    mount,
  }) => {
    const component = await mount(story)
    const button = component.getByRole('button', { name: 'Loading filled' })
    await expect(button).toHaveAttribute('aria-busy', 'true')
    await expect(button).toHaveAttribute('data-loading')
    await expect(button).toHaveAttribute('aria-disabled', 'true')
    await expect(
      button.locator('[data-name="ui-progress-circular"]'),
    ).toBeVisible()
    const width = (await box(button)).width
    await component.getByTestId('toggle-loading').click()
    await expect(button).not.toHaveAttribute('aria-busy')
    await expect(
      button.locator('[data-name="ui-progress-circular"]'),
    ).toHaveCount(0)
    expect((await box(button)).width).toBe(width)
  })

  test('show that they are active', async ({ mount }) => {
    const component = await mount(story)
    const active = component.getByRole('button', { name: 'Active outlined' })
    await expect(active).toHaveAttribute('data-active')
    expect(await css(active, 'background-color')).not.toBe('rgba(0, 0, 0, 0)')
  })
})

test.describe('UiButtonGroup', () => {
  const story = 'ui/button/UiButton/Groups'

  for (const [shape, outer] of [
    ['square', '0px'],
    ['rounded', '4px'],
    ['pill', '9999px'],
  ]) {
    test(`owns the outer corners with the ${shape} shape`, async ({
      mount,
    }) => {
      const component = await mount(story, { shape })
      const group = component.getByRole('group', { name: 'Zoom' })
      const buttons = group.getByRole('button')
      await expect(buttons).toHaveCount(3)
      await expect(buttons.first()).toHaveCSS('border-top-left-radius', outer)
      await expect(buttons.first()).toHaveCSS('border-top-right-radius', '0px')
      await expect(buttons.nth(1)).toHaveCSS('border-top-left-radius', '0px')
      await expect(buttons.nth(1)).toHaveCSS('border-top-right-radius', '0px')
      await expect(buttons.last()).toHaveCSS('border-top-left-radius', '0px')
      await expect(buttons.last()).toHaveCSS('border-top-right-radius', outer)
      // Neighbours share their border
      const [a, b] = [await box(buttons.first()), await box(buttons.nth(1))]
      expect(b.x).toBeCloseTo(a.x + a.width - 1, 0)
    })
  }

  test('gives its buttons the outlined variant', async ({ mount }) => {
    const component = await mount(story)
    const zoomIn = component.getByRole('button', { name: 'Zoom in' })
    expect(await css(zoomIn, 'border-top-color')).not.toBe('rgba(0, 0, 0, 0)')
  })
})

test.describe('UiToggleGroup', () => {
  const story = 'ui/button/UiButton/Groups'

  test('keeps one toggle pressed when mandatory', async ({ mount }) => {
    const component = await mount(story)
    const view = component.getByRole('group', { name: 'View' })
    const map = view.getByRole('button', { name: 'Map' })
    const chart = view.getByRole('button', { name: 'Chart' })
    await expect(map).toHaveAttribute('aria-pressed', 'true')
    await chart.click()
    await expect(chart).toHaveAttribute('aria-pressed', 'true')
    await expect(map).toHaveAttribute('aria-pressed', 'false')
    await expect(component.getByTestId('view')).toHaveText('chart')
    await chart.click()
    await expect(chart).toHaveAttribute('aria-pressed', 'true')
    await expect(component.getByTestId('view')).toHaveText('chart')
  })

  test('moves between toggles with the arrow keys', async ({ mount, page }) => {
    const component = await mount(story)
    const view = component.getByRole('group', { name: 'View' })
    await view.getByRole('button', { name: 'Map' }).focus()
    await page.keyboard.press('ArrowRight')
    const chart = view.getByRole('button', { name: 'Chart' })
    await expect(chart).toBeFocused()
    await page.keyboard.press('Space')
    await expect(component.getByTestId('view')).toHaveText('chart')
  })

  test('presses several toggles with multiple', async ({ mount }) => {
    const component = await mount(story)
    const format = component.getByRole('group', { name: 'Format' })
    await format.getByRole('button', { name: 'Italic' }).click()
    await expect(component.getByTestId('formats')).toHaveText('bold,italic')
    await format.getByRole('button', { name: 'Bold' }).click()
    await expect(component.getByTestId('formats')).toHaveText('italic')
  })

  test('unpresses a toggle unless mandatory', async ({ mount }) => {
    const component = await mount(story)
    const period = component.getByRole('group', { name: 'Period' })
    const day = period.getByRole('button', { name: 'Day' })
    await day.click()
    await expect(component.getByTestId('period')).toHaveText('day')
    await day.click()
    await expect(component.getByTestId('period')).toHaveText('null')
  })

  test('stacks a vertical group with top and bottom corners', async ({
    mount,
  }) => {
    const component = await mount(story, { shape: 'rounded' })
    const toggles = component
      .getByRole('group', { name: 'Layers' })
      .getByRole('button')
    await expect(toggles.first()).toHaveCSS('border-top-left-radius', '4px')
    await expect(toggles.first()).toHaveCSS('border-bottom-left-radius', '0px')
    await expect(toggles.last()).toHaveCSS('border-top-left-radius', '0px')
    await expect(toggles.last()).toHaveCSS('border-bottom-left-radius', '4px')
    const [a, b] = [await box(toggles.first()), await box(toggles.nth(1))]
    expect(b.x).toBe(a.x)
    expect(b.y).toBeCloseTo(a.y + a.height - 1, 0)
  })

  test('rounds the outer corners of toggles with a tooltip', async ({
    mount,
  }) => {
    const component = await mount(story, { shape: 'rounded' })
    const toggles = component
      .getByRole('group', { name: 'Units' })
      .getByRole('button')
    await expect(toggles.first()).toHaveCSS('border-radius', '4px 0px 0px 4px')
    await expect(toggles.nth(1)).toHaveCSS('border-radius', '0px')
    await expect(toggles.last()).toHaveCSS('border-radius', '0px 4px 4px 0px')
  })

  test('fills the pressed toggle so its state reads at 3:1', async ({
    mount,
  }) => {
    for (const theme of ['light', 'dark']) {
      const component = await mount(story, { theme })
      const map = component.getByRole('button', { name: 'Map' })
      await expect(map).toHaveAttribute('aria-pressed', 'true')
      expect((await contrast(map)).fill, theme).toBeGreaterThanOrEqual(3)
      const chart = component.getByRole('button', { name: 'Chart' })
      expect((await contrast(chart)).fill, theme).toBeLessThan(3)
    }
  })
})

test.describe('UiChip', () => {
  test('has the chip height of the density', async ({ mount }) => {
    for (const [density, height] of [
      ['compact', 24],
      ['comfortable', 28],
      ['touch', 32],
    ] as const) {
      const component = await mount('ui/chip/UiChip/Chips', { density })
      expect((await box(component.getByTestId('icon'))).height).toBe(height)
    }
  })

  test('is round unless square', async ({ mount }) => {
    const component = await mount('ui/chip/UiChip/Chips', { shape: 'rounded' })
    await expect(component.getByTestId('icon')).toHaveCSS(
      'border-top-left-radius',
      '9999px',
    )
    await expect(component.getByTestId('square')).toHaveCSS(
      'border-top-left-radius',
      '4px',
    )
  })

  test('takes a custom colour', async ({ mount }) => {
    const component = await mount('ui/chip/UiChip/Chips')
    const custom = component.getByTestId('custom')
    expect(await css(custom, 'background-color')).toBe(
      'color(srgb 0.913725 0.117647 0.388235 / 0.12)',
    )
  })

  test('is a toggle in a chip group', async ({ mount }) => {
    const component = await mount('ui/chip/UiChip/Group', {
      density: 'touch',
    })
    const period = component.getByRole('group', { name: 'Period' })
    const week = period.getByRole('button', { name: 'Week' })
    await week.click()
    await expect(week).toHaveAttribute('aria-pressed', 'true')
    await expect(week.locator('[data-name="ui-icon"]')).toHaveClass(/mdi-check/)
    await expect(component.getByTestId('one')).toHaveText('week')
    expect(await hitArea(week)).toMatchObject({ height: 44 })
    // The scrolling group does not clip the hit area: a tap 5px above the
    // chip still reaches it
    const w = await box(week)
    const hit = await week.evaluate(
      (el, [x, y]) => el.contains(document.elementFromPoint(x, y)),
      [w.x + w.width / 2, w.y - 5],
    )
    expect(hit).toBe(true)

    const parameters = component.getByRole('group', { name: 'Parameters' })
    await parameters.getByRole('button', { name: 'Wind' }).click()
    await expect(component.getByTestId('many')).toHaveText('rain,wind')
    await parameters.getByRole('button', { name: 'Water level' }).click({
      force: true,
    })
    await expect(component.getByTestId('many')).toHaveText('rain,wind')
  })
})

test.describe('UiBadge', () => {
  test('shows a count, its maximum and a dot', async ({ mount }) => {
    const component = await mount('ui/badge/UiBadge/Badges')
    const mark = (id: string) =>
      component.getByTestId(id).locator('[data-name="ui-badge-mark"]')
    await expect(mark('count')).toHaveText('3')
    await expect(mark('count')).toHaveAttribute('aria-hidden', 'true')
    await expect(component.getByTestId('count')).toContainText('3 new messages')
    await expect(mark('max')).toHaveText('99+')
    expect(await box(mark('dot'))).toMatchObject({ width: 8, height: 8 })
    await expect(mark('inline')).toHaveCSS('position', 'static')
    await expect(mark('count')).toHaveCSS('position', 'absolute')
  })
})

test.describe('UiDivider and UiSpacer', () => {
  test('separate content', async ({ mount }) => {
    const component = await mount('ui/divider/UiDivider/Layout')
    const horizontal = component.getByTestId('horizontal')
    await expect(horizontal).toHaveAttribute('role', 'separator')
    expect((await box(horizontal)).height).toBe(1)
    await expect(component.getByTestId('decorative')).not.toHaveAttribute(
      'role',
      'separator',
    )
    const vertical = component.getByTestId('vertical')
    await expect(vertical).toHaveAttribute('aria-orientation', 'vertical')
    const toolbar = await box(component.getByTestId('toolbar'))
    const v = await box(vertical)
    expect(v.width).toBe(1)
    expect(v.height).toBe(toolbar.height)
    const save = await box(component.getByRole('button', { name: 'Save' }))
    expect(save.x + save.width).toBeCloseTo(toolbar.x + toolbar.width, 0)
  })

  test('names a control with a label', async ({ mount }) => {
    const component = await mount('ui/divider/UiDivider/Layout')
    await expect(component.getByLabel('Name')).toHaveAttribute(
      'id',
      'story-name',
    )
  })
})

test.describe('Progress', () => {
  test('is a progressbar with a label, decorative without', async ({
    mount,
  }) => {
    const component = await mount('ui/progress/UiProgress/Progress')
    const spinner = component.getByRole('progressbar', {
      name: 'Loading locations',
    })
    await expect(spinner).not.toHaveAttribute('aria-valuenow')
    await expect(spinner).toHaveAttribute('data-indeterminate')
    const download = component.getByRole('progressbar', { name: 'Download' })
    await expect(download).toHaveAttribute('aria-valuenow', '40')
    await expect(component.getByTestId('decorative')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
    expect(await box(component.getByTestId('decorative'))).toMatchObject({
      width: 20,
      height: 20,
    })
    await expect(component.getByRole('progressbar')).toHaveCount(4)
  })

  test('fills the bar to its value', async ({ mount }) => {
    const component = await mount('ui/progress/UiProgress/Progress')
    const bar = component.getByRole('progressbar', { name: 'Import' })
    await expect(bar).toHaveAttribute('aria-valuenow', '40')
    const track = await box(bar)
    const indicator = await box(
      bar.locator('[data-name="ui-progress-indicator"]'),
    )
    expect(indicator.width / track.width).toBeCloseTo(0.4, 2)
    expect(track.height).toBe(4)
  })

  test('stops moving for reduced motion', async ({ mount, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const component = await mount('ui/progress/UiProgress/Progress')
    const spinner = component
      .getByRole('progressbar', { name: 'Loading locations' })
      .locator('svg')
    await expect(spinner).toHaveCSS('animation-name', 'none')
  })
})

test.describe('UiSkeleton', () => {
  test('is decorative unless labelled, and pulses', async ({ mount, page }) => {
    const component = await mount('ui/skeleton/UiSkeleton/Skeletons')
    const skeletons = component.locator('[data-name="ui-skeleton"]')
    await expect(skeletons).toHaveCount(5)
    await expect(component.getByRole('status')).toHaveText('Loading locations')
    await expect(skeletons.first()).toHaveAttribute('aria-hidden', 'true')
    const bone = skeletons.first().locator('div').first()
    await expect(bone).toHaveCSS('animation-name', 'pulse')
    expect(
      (await box(component.locator('[data-type="image"] > div'))).height,
    ).toBe(120)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(bone).toHaveCSS('animation-name', 'none')
  })
})

test.describe('UiAlert', () => {
  test('announces errors and warnings as alerts', async ({ mount }) => {
    const component = await mount('ui/alert/UiAlert/Alerts')
    await expect(component.getByRole('alert')).toHaveCount(6)
    await expect(component.getByRole('status')).toHaveCount(6)
    await expect(
      component.getByTestId('filled-error').locator('[data-name="ui-icon"]'),
    ).toHaveClass(/mdi-close-circle/)
  })

  test('has the colour of its type in both themes', async ({ mount }) => {
    for (const [theme, error, onError] of [
      ['light', 'rgb(176, 0, 32)', 'rgb(255, 255, 255)'],
      ['dark', 'rgb(207, 102, 121)', 'rgb(0, 0, 0)'],
    ]) {
      const component = await mount('ui/alert/UiAlert/Alerts', { theme })
      const filled = component.getByTestId('filled-error')
      await expect(filled).toHaveCSS('background-color', error)
      await expect(filled).toHaveCSS('color', onError)
      await expect(component.getByTestId('outlined-error')).toHaveCSS(
        'border-top-color',
        error,
      )
    }
  })

  test('closes', async ({ mount }) => {
    const component = await mount('ui/alert/UiAlert/Closable')
    const alert = component.getByRole('alert')
    await expect(alert).toContainText('Import failed')
    await expect(
      component.getByTestId('no-icon').locator('[data-name="ui-icon"]'),
    ).toHaveCount(0)
    await alert.getByRole('button', { name: 'Close' }).click()
    await expect(component.getByRole('alert')).toHaveCount(0)
    await expect(component.getByTestId('closed')).toHaveText('1')
  })
})

test.describe('Colour contrast of chips and alerts', () => {
  test('filled chips and alerts have 4.5:1 text', async ({ mount }) => {
    for (const theme of ['light', 'dark']) {
      const chips = await mount('ui/chip/UiChip/Chips', { theme })
      const filled = chips
        .getByTestId('row-filled')
        .locator('[data-name="ui-chip"]')
      for (const chip of await filled.all()) {
        const name = `filled ${await chip.textContent()}, ${theme}`
        expect((await contrast(chip)).text, name).toBeGreaterThanOrEqual(4.5)
      }
      const alerts = await mount('ui/alert/UiAlert/Alerts', { theme })
      for (const type of ['info', 'success', 'warning', 'error']) {
        const alert = alerts.getByTestId(`filled-${type}`)
        expect(
          (await contrast(alert)).text,
          `filled ${type}, ${theme}`,
        ).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  // The colours themselves, so a component that takes another text token than
  // the one of its fill is noticed; fillContrast.test.ts only knows tokens
  for (const { theme, primary, onPrimary, onError, error } of [
    {
      theme: 'light',
      primary: 'rgb(24, 103, 192)',
      onPrimary: 'rgb(255, 255, 255)',
      error: 'rgb(176, 0, 32)',
      onError: 'rgb(255, 255, 255)',
    },
    {
      theme: 'dark',
      primary: 'rgb(33, 150, 243)',
      onPrimary: 'rgb(0, 0, 0)',
      error: 'rgb(207, 102, 121)',
      onError: 'rgb(0, 0, 0)',
    },
  ]) {
    test(`a filled button and a toast have their colours in ${theme}`, async ({
      mount,
      page,
    }) => {
      const buttons = await mount('ui/button/UiButton/States', { theme })
      const button = buttons
        .getByTestId('row-filled')
        .getByRole('button', { name: 'Download filled' })
      await expect(button).toHaveCSS('background-color', primary)
      await expect(button).toHaveCSS('color', onPrimary)
      await button.hover()
      await expect(button).toHaveCSS('filter', 'brightness(1.1)')
      await expect(button).toHaveCSS('background-color', primary)
      await expect(button).toHaveCSS('color', onPrimary)

      const toasts = await mount('ui/toast/UiToast/Toasts', { theme })
      for (const [name, text, fill, ink] of [
        ['Success', 'Workflow started', 'rgb(76, 175, 80)', 'rgb(0, 0, 0)'],
        ['Error', 'Download failed', error, onError],
      ]) {
        await toasts.getByRole('button', { name, exact: true }).click()
        const toast = page.locator('[data-name="ui-toast"]', { hasText: text })
        await expect(toast).toHaveCSS('background-color', fill)
        await expect(toast.getByText(text)).toHaveCSS('color', ink)
      }
    })
  }

  test('tonal, outlined and text variants have 4.5:1 text', async ({
    mount,
  }) => {
    for (const theme of ['light', 'dark']) {
      const chips = await mount('ui/chip/UiChip/Chips', { theme })
      for (const variant of ['tonal', 'outlined', 'text']) {
        const row = chips
          .getByTestId(`row-${variant}`)
          .locator('[data-name="ui-chip"]')
        for (const chip of await row.all()) {
          const name = `${variant} ${await chip.textContent()}, ${theme}`
          expect((await contrast(chip)).text, name).toBeGreaterThanOrEqual(4.5)
        }
      }
      const alerts = await mount('ui/alert/UiAlert/Alerts', { theme })
      for (const variant of ['tonal', 'outlined']) {
        for (const type of ['info', 'success', 'warning', 'error']) {
          const alert = alerts.getByTestId(`${variant}-${type}`)
          expect(
            (await contrast(alert)).text,
            `${variant} ${type}, ${theme}`,
          ).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })
})
