import { test, expect, type Locator, type Page } from '@playwright/test'

// Shape, border weight, elevation, button text and focus ring (#2453), for
// src/components/ui and, through the bridge, Vuetify components

function css(locator: Locator, property: string) {
  return locator.evaluate(
    (el, name) => getComputedStyle(el).getPropertyValue(name),
    property,
  )
}

/** Sets or removes a style attribute on <html> */
function setHtml(page: Page, name: string, value: string | null) {
  return page.locator('html').evaluate(
    (el, [n, v]) => {
      if (v === null) el.removeAttribute(n!)
      else el.setAttribute(n!, v)
    },
    [name, value],
  )
}

async function choose(component: Locator, shape: string) {
  await component
    .getByRole('group', { name: 'Shape' })
    .getByRole('button', { name: shape, exact: true })
    .click()
  await expect(component.getByTestId('shape')).toHaveText(shape)
}

function parts(component: Locator, page: Page) {
  return {
    button: component.getByRole('button', { name: 'Save' }),
    outlined: component.getByRole('button', { name: 'Cancel' }),
    select: component.getByRole('combobox', { name: 'Parameter' }),
    card: component.getByTestId('ui-card'),
    menu: page.getByRole('menu'),
    menuItem: page.getByRole('menuitem', { name: 'Refresh' }),
    vBtn: component.getByTestId('v-btn'),
    vBtnOutlined: component.getByTestId('v-btn-outlined'),
    vBtnIcon: component.getByTestId('v-btn-icon'),
    vBtnRounded0: component.getByTestId('v-btn-rounded-0'),
    vChip: component.getByTestId('v-chip'),
    vCard: component.getByTestId('v-card'),
    vField: component.locator('.v-field'),
  }
}

async function openMenu(component: Locator, page: Page) {
  await component.getByRole('button', { name: 'Actions' }).click()
  await expect(page.getByRole('menu')).toBeVisible()
}

test.afterEach(async ({ page }) => {
  for (const name of ['data-border', 'data-elevation', 'data-button-text']) {
    await setHtml(page, name, null)
  }
})

test.describe('shape', () => {
  test('is rounded by default and looks as before', async ({ mount, page }) => {
    const component = await mount('ui/style/Style/OnHtml')
    await expect(page.locator('html')).toHaveAttribute('data-shape', 'rounded')
    const p = parts(component, page)

    for (const control of [p.button, p.select, p.card, p.vBtn, p.vCard]) {
      await expect(control).toHaveCSS('border-radius', '4px')
    }
    await expect(p.vField).toHaveCSS('border-radius', '4px')
    // Vuetify's own defaults stay: pill chips, round icon buttons
    await expect(p.vChip).toHaveCSS('border-radius', '9999px')
    await expect(p.vBtnIcon).toHaveCSS('border-radius', '50%')
    await openMenu(component, page)
    await expect(p.menu).toHaveCSS('border-radius', '4px')
    await expect(p.menuItem).toHaveCSS('border-radius', '2px')
  })

  test('square removes every rounded corner', async ({ mount, page }) => {
    const component = await mount('ui/style/Style/OnHtml')
    await choose(component, 'square')
    await expect(page.locator('html')).toHaveAttribute('data-shape', 'square')
    const p = parts(component, page)

    for (const element of [
      p.button,
      p.outlined,
      p.select,
      p.card,
      p.vBtn,
      p.vBtnIcon,
      p.vChip,
      p.vCard,
      p.vField,
    ]) {
      await expect(element).toHaveCSS('border-radius', '0px')
    }
    await openMenu(component, page)
    await expect(p.menu).toHaveCSS('border-radius', '0px')
    // The nested radius is clamped instead of going negative
    await expect(p.menuItem).toHaveCSS('border-radius', '0px')
  })

  test('pill rounds controls but not containers', async ({ mount, page }) => {
    const component = await mount('ui/style/Style/OnHtml')
    await choose(component, 'pill')
    const p = parts(component, page)

    for (const control of [p.button, p.select, p.vBtn, p.vChip, p.vField]) {
      await expect(control).toHaveCSS('border-radius', '9999px')
    }
    for (const container of [p.card, p.vCard]) {
      await expect(container).toHaveCSS('border-radius', '4px')
    }
    await openMenu(component, page)
    await expect(p.menu).toHaveCSS('border-radius', '4px')
    await expect(p.menuItem).toHaveCSS('border-radius', '2px')
  })

  test('keeps an explicit rounded prop on Vuetify components', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/style/Style/OnHtml')
    await choose(component, 'pill')
    await expect(parts(component, page).vBtnRounded0).toHaveCSS(
      'border-radius',
      '0px',
    )
  })

  test('follows a data-shape on a subtree', async ({ mount }) => {
    const component = await mount('ui/style/Style/Matrix')
    for (const theme of ['light', 'dark']) {
      for (const density of ['compact', 'comfortable', 'touch']) {
        const cell = (shape: string) =>
          component.getByTestId(`cell-${theme}-${density}-${shape}`)
        const radius = async (shape: string) => ({
          button: await css(
            cell(shape).getByRole('button', { name: 'Save' }),
            'border-radius',
          ),
          card: await css(cell(shape).getByTestId('card'), 'border-radius'),
        })
        expect(await radius('square')).toEqual({ button: '0px', card: '0px' })
        expect(await radius('rounded')).toEqual({ button: '4px', card: '4px' })
        expect(await radius('pill')).toEqual({ button: '9999px', card: '4px' })
      }
    }
  })
})

test.describe('border weight', () => {
  test('is 1px by default and follows data-border', async ({ mount, page }) => {
    const component = await mount('ui/style/Style/OnHtml')
    const p = parts(component, page)
    const height = async () => (await p.button.boundingBox())!.height

    await expect(p.outlined).toHaveCSS('border-top-width', '1px')
    await expect(p.select).toHaveCSS('border-top-width', '1px')
    await expect(p.vBtnOutlined).toHaveCSS('border-top-width', '1px')
    const defaultHeight = await height()

    await setHtml(page, 'data-border', 'bold')
    await expect(p.outlined).toHaveCSS('border-top-width', '2px')
    await expect(p.select).toHaveCSS('border-top-width', '2px')
    await expect(p.card).toHaveCSS('border-top-width', '2px')
    await expect(p.vBtnOutlined).toHaveCSS('border-top-width', '2px')
    expect(
      await css(
        p.vField.locator('.v-field__outline'),
        '--v-field-border-width',
      ),
    ).toBe('2px')
    // Filled and outlined buttons keep the same size
    expect((await p.outlined.boundingBox())!.height).toBe(await height())
    expect(await height()).toBe(defaultHeight)

    await openMenu(component, page)
    await expect(p.menu).toHaveCSS('border-top-width', '2px')
  })
})

test.describe('elevation', () => {
  test('flat removes the shadows', async ({ mount, page }) => {
    const component = await mount('ui/style/Style/OnHtml')
    const p = parts(component, page)
    expect(await css(p.card, 'box-shadow')).not.toBe('none')
    expect(await css(p.vCard, 'box-shadow')).toContain('0.3)')

    await setHtml(page, 'data-elevation', 'flat')
    // The card is inside a themed frame, which sets the shadows again
    await expect(p.card).toHaveCSS('box-shadow', 'none')
    // Vuetify's shadow colours become fully transparent (after its
    // box-shadow transition)
    await expect
      .poll(() => css(p.vCard, 'box-shadow'))
      .toBe(
        'rgba(0, 0, 0, 0) 0px 1px 2px 0px, rgba(0, 0, 0, 0) 0px 1px 3px 1px',
      )
    await openMenu(component, page)
    await expect(p.menu).toHaveCSS('box-shadow', 'none')
  })

  test('flat also applies in a dark theme', async ({ mount, page }) => {
    const component = await mount('ui/style/Style/OnHtml', { theme: 'dark' })
    await setHtml(page, 'data-elevation', 'flat')
    await expect(parts(component, page).card).toHaveCSS('box-shadow', 'none')
  })
})

test.describe('button text', () => {
  test('keeps the case by default and can be uppercase', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/style/Style/OnHtml')
    const p = parts(component, page)
    await expect(p.button).toHaveCSS('text-transform', 'none')
    await expect(p.vBtn).toHaveCSS('text-transform', 'none')
    const vuetifySpacing = await css(p.vBtn, 'letter-spacing')

    await setHtml(page, 'data-button-text', 'uppercase')
    await expect(p.button).toHaveCSS('text-transform', 'uppercase')
    await expect(p.vBtn).toHaveCSS('text-transform', 'uppercase')
    expect(await css(p.button, 'letter-spacing')).not.toBe('normal')
    expect(await css(p.vBtn, 'letter-spacing')).not.toBe(vuetifySpacing)
  })
})

test.describe('focus ring', () => {
  test('is --ui-ring-width wide', async ({ mount, page }) => {
    const component = await mount('ui/style/Style/OnHtml')
    const { button, select } = parts(component, page)
    await button.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(button).toBeFocused()
    await expect(button).toHaveCSS('outline-width', '2px')
    await expect(button).toHaveCSS('outline-style', 'solid')
    await expect(button).toHaveCSS('outline-offset', '2px')

    await component.evaluate((el) =>
      el.style.setProperty('--ui-ring-width', '3px'),
    )
    await expect(button).toHaveCSS('outline-width', '3px')
    await select.focus()
    await expect(select).toHaveCSS('outline-width', '3px')
  })
})

// Theme presets (#2470): tokens per data-preset, also on a subtree, and the
// Vuetify colours and shapes that follow them
test.describe('presets', () => {
  test('change the tokens of our and Vuetify components', async ({ mount }) => {
    const component = await mount('ui/style/Style/Presets')
    const cell = (name: string) => component.getByTestId(name)

    const tempo = cell('preset-tempo-light')
    await expect(tempo.getByRole('button', { name: 'Save' })).toHaveCSS(
      'background-color',
      'rgb(23, 23, 23)',
    )
    await expect(tempo.getByRole('button', { name: 'Save' })).toHaveCSS(
      'border-radius',
      '6px',
    )
    await expect(tempo.getByTestId('card')).toHaveCSS('border-radius', '8px')
    await expect(tempo.locator('.v-btn')).toHaveCSS(
      'background-color',
      'rgb(0, 105, 168)',
    )
    await expect(tempo.locator('.v-btn')).toHaveCSS('border-radius', '6px')

    // The dark theme on the same element as the preset
    await expect(
      cell('preset-tempo-dark').getByRole('button', { name: 'Save' }),
    ).toHaveCSS('background-color', 'rgb(245, 245, 245)')

    const material3 = cell('preset-material3-light')
    await expect(material3.getByRole('button', { name: 'Save' })).toHaveCSS(
      'border-radius',
      '9999px',
    )
    await expect(material3.getByTestId('card')).toHaveCSS(
      'border-radius',
      '12px',
    )

    const flat = cell('preset-flat-light')
    await expect(flat.getByTestId('card')).toHaveCSS('border-radius', '0px')
    await expect(flat.getByTestId('card')).toHaveCSS('box-shadow', 'none')
    await expect(flat.locator('.v-btn')).toHaveCSS('border-radius', '0px')

    await expect(
      cell('preset-high-contrast-light').getByRole('button', {
        name: 'Cancel',
      }),
    ).toHaveCSS('border-top-width', '2px')

    // Lintblauw on our and Vuetify's primary buttons
    const rijkshuisstijl = cell('preset-rijkshuisstijl-light')
    for (const button of [
      rijkshuisstijl.getByRole('button', { name: 'Save' }),
      rijkshuisstijl.locator('.v-btn'),
    ]) {
      await expect(button).toHaveCSS('background-color', 'rgb(21, 66, 115)')
    }

    // material is the defaults of ui.css
    await expect(
      cell('preset-material-light').getByRole('button', { name: 'Save' }),
    ).toHaveCSS('border-radius', '4px')
  })

  test('tempo has the borders, radii and states of the Tempo app', async ({
    mount,
    page,
  }) => {
    await mount('ui/style/Style/Presets', { presets: ['tempo'] })
    const cell = page.getByTestId('preset-tempo-light')

    // Controls have a stronger border than containers
    await expect(cell.getByRole('button', { name: 'Cancel' })).toHaveCSS(
      'border-top-color',
      'rgb(212, 212, 212)',
    )
    await expect(cell.getByRole('combobox')).toHaveCSS(
      'border-top-color',
      'rgb(212, 212, 212)',
    )
    await expect(cell.getByTestId('card')).toHaveCSS(
      'border-top-color',
      'rgb(229, 229, 229)',
    )

    const save = cell.getByRole('button', { name: 'Save' })
    await save.hover()
    await expect(save).toHaveCSS('background-color', 'rgb(64, 64, 64)')

    // Menus are teleported to <body>, so they follow the preset on <html>
    await page.evaluate(() => {
      document.documentElement.dataset.preset = 'tempo'
    })
    await cell.getByRole('button', { name: 'Actions' }).click()
    await expect(page.getByRole('menu')).toHaveCSS('border-radius', '8px')
    await expect(page.getByRole('menuitem').first()).toHaveCSS(
      'border-radius',
      '4px',
    )
    await page.evaluate(() => {
      document.documentElement.dataset.preset = 'material'
    })
  })

  test('tempo marks a pressed toggle like a checked segmented item', async ({
    mount,
    page,
  }) => {
    for (const [theme, active, border] of [
      ['light', 'rgb(229, 229, 229)', 'rgb(212, 212, 212)'],
      ['dark', 'rgb(64, 64, 64)', 'rgb(64, 64, 64)'],
    ]) {
      const component = await mount('ui/button/UiButton/Groups', {
        shape: 'rounded',
        theme,
      })
      // The story follows the preset on <html>
      await page.evaluate(() => {
        document.documentElement.dataset.preset = 'tempo'
      })
      const pressed = component.getByRole('button', { name: 'Map' })
      await expect(pressed).toHaveAttribute('aria-pressed', 'true')
      await expect(pressed).toHaveCSS('background-color', active)
      await expect(pressed).toHaveCSS('border-top-color', border)
    }
    await page.evaluate(() => {
      document.documentElement.dataset.preset = 'material'
    })
  })

  test('lose to the brand colours', async ({ mount, page }) => {
    const component = await mount('ui/style/Style/Presets', {
      presets: ['tempo'],
    })
    await page.evaluate(() => {
      const style = document.createElement('style')
      style.id = 'test-brand'
      style.textContent =
        "@layer theme { :root, [data-theme='light'] { --ui-brand: #e30613; } }"
      document.head.append(style)
    })
    await expect(
      component.getByTestId('preset-tempo-light').getByTestId('card'),
    ).toHaveCSS('border-radius', '8px')
    const brand = await component
      .getByTestId('preset-tempo-light')
      .evaluate((el) => getComputedStyle(el).getPropertyValue('--ui-brand'))
    expect(brand.trim()).toBe('#e30613')
    await page.evaluate(() => document.getElementById('test-brand')?.remove())
  })
})

test.describe('table style compatibility', () => {
  test('keeps table editing stable in every light and dark preset', async ({
    mount,
    page,
  }, testInfo) => {
    const component = await mount('ui/style/Style/Presets')
    for (const preset of [
      'material',
      'tempo',
      'material3',
      'fluent',
      'flat',
      'high-contrast',
    ]) {
      for (const theme of ['light', 'dark']) {
        const cell = component.getByTestId(`preset-${preset}-${theme}`)
        const table = cell.getByRole('table', {
          name: 'Station observations',
        })
        const panel = cell.locator('.ui-table-panel')
        const expected = await panel.evaluate((element) => {
          const reference = document.createElement('span')
          reference.style.cssText =
            'border-radius: var(--ui-radius-container); border: var(--ui-border-width) solid var(--ui-table-row-border); font-family: var(--font-family, inherit); background: var(--ui-table-header-bg); color: var(--ui-table-header-text); font-weight: var(--ui-table-header-weight)'
          element.parentElement!.append(reference)
          const style = getComputedStyle(reference)
          const result = {
            radius: style.borderRadius,
            border: style.borderTopWidth,
            rowBorder: style.borderBottomColor,
            selectedRowBorder: '',
            font: style.fontFamily,
            headerBackground: style.backgroundColor,
            headerText: style.color,
            headerWeight: style.fontWeight,
            hoverBackground: '',
            selectedBackground: '',
            editorBackground: '',
            editorFocusBackground: '',
          }
          reference.style.background = 'var(--ui-table-hover-bg)'
          result.hoverBackground = style.backgroundColor
          reference.style.background = 'var(--ui-table-selected-bg)'
          result.selectedBackground = style.backgroundColor
          reference.style.borderColor = 'var(--ui-table-selected-row-border)'
          result.selectedRowBorder = style.borderBottomColor
          reference.style.background = 'var(--ui-table-editor-bg)'
          result.editorBackground = style.backgroundColor
          reference.style.background = 'var(--ui-table-editor-focus-bg)'
          result.editorFocusBackground = style.backgroundColor
          reference.remove()
          return result
        })
        await expect(panel).toHaveCSS('border-radius', expected.radius)
        await expect(panel).toHaveCSS('border-top-width', expected.border)
        await expect(panel).toHaveCSS('font-family', expected.font)
        const header = table.getByRole('columnheader', {
          name: 'Station',
          exact: true,
        })
        await expect(header).toHaveCSS(
          'background-color',
          expected.headerBackground,
        )
        await expect(header).toHaveCSS('color', expected.headerText)
        await expect(header).toHaveCSS('font-weight', expected.headerWeight)
        const alphen = table.getByRole('row', { name: /Alphen/ })
        const delft = table.getByRole('row', { name: /Delft/ })
        const alphenName = alphen.getByRole('cell', {
          name: 'Alphen',
          exact: true,
        })
        await alphenName.hover()
        await expect(alphenName).toHaveCSS(
          'background-color',
          expected.hoverBackground,
        )
        await expect(alphenName).toHaveCSS(
          'border-bottom-color',
          expected.rowBorder,
        )
        await alphenName.click()
        await delft
          .getByRole('cell', { name: 'Delft', exact: true })
          .click({ modifiers: ['Shift'] })
        await expect(alphenName).toHaveCSS(
          'background-color',
          expected.selectedBackground,
        )
        for (const row of [alphen, delft]) {
          const valueCell = row.getByRole('cell').nth(3)
          await expect(valueCell).toHaveCSS(
            'border-bottom-color',
            expected.selectedRowBorder,
          )
          await expect(valueCell).toHaveCSS(
            'border-bottom-width',
            expected.border,
          )
        }
        const rowHeight = (await alphenName.boundingBox())!.height
        const densityHeight =
          preset === 'material3' || preset === 'high-contrast' ? 40 : 32
        expect(rowHeight).toBeGreaterThanOrEqual(densityHeight)
        expect(rowHeight).toBeLessThan(densityHeight + 1)
        const geometry = () =>
          table.evaluate((element) =>
            Array.from(element.querySelectorAll('th, td')).map((item) => {
              const box = item.getBoundingClientRect()
              return [box.width, box.height]
            }),
          )
        const before = await geometry()
        await cell
          .getByRole('button', { name: 'Edit value for Alphen', exact: true })
          .click()
        const input = cell.getByRole('textbox', {
          name: 'Alphen value',
          exact: true,
        })
        await input.fill('invalid')
        expect(await geometry()).toEqual(before)
        await expect(input).toHaveAttribute('aria-invalid', 'true')
        await expect(input).toHaveCSS('border-top-width', expected.border)
        await expect(input).toHaveCSS(
          'background-color',
          expected.editorFocusBackground,
        )
        await expect(input).toHaveCSS(
          'outline-style',
          preset === 'high-contrast' ? 'solid' : 'none',
        )
        if (preset === 'high-contrast') {
          await expect(input).toHaveCSS('outline-width', '3px')
        }
        await expect(input.locator('..').locator('..')).toHaveCSS(
          'box-shadow',
          'none',
        )
        await page.keyboard.press('ArrowDown')
        await expect(
          cell.getByRole('textbox', { name: 'Delft value', exact: true }),
        ).toBeFocused()
        await expect(input).toHaveCSS(
          'background-color',
          expected.editorBackground,
        )
        const bounds = await table.boundingBox()
        const error = await cell.getByRole('status').boundingBox()
        expect(error!.y).toBeGreaterThanOrEqual(bounds!.y + bounds!.height)
        await cell.screenshot({
          path: testInfo.outputPath(`table-${preset}-${theme}.png`),
        })
        await cell.getByRole('button', { name: 'Discard', exact: true }).click()
        await expect(input).toHaveCount(0)
      }
    }
  })

  test('centers checked and mixed marks across presets, shapes and border weights', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/style/Style/Presets')
    for (const preset of [
      'material',
      'tempo',
      'material3',
      'fluent',
      'flat',
      'high-contrast',
    ]) {
      const cell = component.getByTestId(`preset-${preset}-light`)
      const frame = cell.locator('[data-preset]')
      const rowCheckbox = cell.getByRole('checkbox', {
        name: 'Select row 1',
        exact: true,
      })
      const headerCheckbox = cell.getByRole('checkbox', {
        name: 'Select all rows',
        exact: true,
      })
      await rowCheckbox.check()
      await expect(headerCheckbox).toHaveJSProperty('indeterminate', true)
      for (const shape of ['square', 'rounded', 'pill']) {
        for (const border of ['hairline', 'normal', 'bold']) {
          await frame.evaluate(
            (element, options) => {
              element.setAttribute('data-shape', options.shape)
              element.setAttribute('data-border', options.border)
            },
            { shape, border },
          )
          for (const checkbox of [rowCheckbox, headerCheckbox]) {
            const mark = await checkbox.evaluate((element) => {
              const style = getComputedStyle(element)
              const markStyle = getComputedStyle(element, '::after')
              const width =
                parseFloat(style.width) -
                parseFloat(style.borderLeftWidth) -
                parseFloat(style.borderRightWidth)
              const height =
                parseFloat(style.height) -
                parseFloat(style.borderTopWidth) -
                parseFloat(style.borderBottomWidth)
              return {
                x:
                  parseFloat(markStyle.left) +
                  parseFloat(markStyle.width) / 2 -
                  width / 2,
                y:
                  parseFloat(markStyle.top) +
                  parseFloat(markStyle.height) / 2 -
                  height / 2,
                mask: markStyle.maskImage,
              }
            })
            expect(mark.x, `${preset}/${shape}/${border} horizontal`).toBe(0)
            expect(mark.y, `${preset}/${shape}/${border} vertical`).toBe(0)
            expect(mark.mask).not.toBe('none')
          }
        }
      }
    }
    await page.emulateMedia({ forcedColors: 'active' })
    const checked = component
      .getByTestId('preset-material-light')
      .getByRole('checkbox', { name: 'Select row 1', exact: true })
    await expect(checked).toHaveCSS('forced-color-adjust', 'none')
    await expect(checked).toBeChecked()
    await page.emulateMedia({ forcedColors: 'none' })
  })

  test('keeps editing stable across the theme, density and shape matrix', async ({
    mount,
  }, testInfo) => {
    const component = await mount('ui/style/Style/Matrix')
    for (const theme of ['light', 'dark']) {
      for (const [density, height, fontSize] of [
        ['compact', 32, '14px'],
        ['comfortable', 40, '14px'],
        ['touch', 44, '16px'],
      ] as const) {
        for (const shape of ['square', 'rounded', 'pill']) {
          const cell = component.getByTestId(
            `cell-${theme}-${density}-${shape}`,
          )
          const table = cell.getByRole('table', {
            name: 'Station observations',
          })
          await expect(cell.locator('.ui-table-panel')).toHaveCSS(
            'border-radius',
            shape === 'square' ? '0px' : '4px',
          )
          await expect(table).toHaveCSS('font-size', fontSize)
          const before = await table.evaluate(async (element) => {
            await document.fonts.ready
            const origin = element.getBoundingClientRect()
            return Array.from(element.querySelectorAll('th, td')).map(
              (item) => {
                const box = item.getBoundingClientRect()
                return [box.y - origin.y, box.width, box.height]
              },
            )
          })
          await cell
            .getByRole('button', { name: 'Edit value for Alphen', exact: true })
            .click()
          const input = cell.getByRole('textbox', {
            name: 'Alphen value',
            exact: true,
          })
          await expect(input).toHaveCSS('font-size', fontSize)
          await input.fill('invalid')
          expect(
            await table.evaluate((element) => {
              const origin = element.getBoundingClientRect()
              return Array.from(element.querySelectorAll('th, td')).map(
                (item) => {
                  const box = item.getBoundingClientRect()
                  return [box.y - origin.y, box.width, box.height]
                },
              )
            }),
          ).toEqual(before)
          const valueCell = input.locator('..').locator('..')
          expect(
            (await valueCell.boundingBox())!.height,
          ).toBeGreaterThanOrEqual(height)
          await expect(valueCell).toHaveCSS('box-shadow', 'none')
          await expect(input).toHaveCSS('border-top-width', '1px')
          await expect(input).toHaveCSS('outline-style', 'none')
          await expect(cell.getByRole('status')).toContainText(
            'Enter a valid number',
          )
          if (shape === 'rounded' && density === 'comfortable') {
            await cell.screenshot({
              path: testInfo.outputPath(`table-matrix-${theme}.png`),
            })
          }
        }
      }
    }
  })

  test('follows border weight with one editable input border', async ({
    mount,
    page,
  }) => {
    const component = await mount('ui/table/UiTableEditing/default')
    await setHtml(page, 'data-border', 'bold')
    await expect(component.locator('.ui-table-panel')).toHaveCSS(
      'border-top-width',
      '2px',
    )
    await component
      .getByRole('button', { name: 'Edit values', exact: true })
      .click()
    const input = component.getByRole('textbox', {
      name: 'Alphen value',
      exact: true,
    })
    await expect(input).toHaveCSS('border-top-width', '2px')
    await expect(input).toHaveCSS('box-shadow', 'none')
    await expect(input).toHaveCSS('outline-style', 'none')
    await expect(
      component.getByRole('table').getByRole('columnheader').first(),
    ).toHaveCSS('border-bottom-width', '2px')
  })
})

// Visual check of our components and the Vuetify bridge for every shape in
// both themes. The baselines are Linux screenshots, the platform CI runs on;
// other platforms render fonts differently, so these tests only run on
// Linux. Update the baselines in the Playwright image with
// `npm run test:component:screenshots`.
test.describe('screenshots', () => {
  test.skip(
    process.platform !== 'linux',
    'Baselines are Linux screenshots; run npm run test:component:screenshots',
  )

  for (const theme of ['light', 'dark'] as const) {
    for (const shape of ['rounded', 'square', 'pill']) {
      test(`${shape} in ${theme}`, async ({ mount, page }) => {
        const component = await mount('ui/style/Style/OnHtml', { theme })
        await choose(component, shape)
        await page.evaluate(() => document.fonts.ready)
        await expect(component).toHaveScreenshot(`${shape}-${theme}.png`)
      })
    }
  }
})
