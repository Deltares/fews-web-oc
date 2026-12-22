import { expect, test, type Locator } from '@playwright/test'

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLinear = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

async function contrastRatio(locator: Locator): Promise<number> {
  const { fg, bg } = await locator.evaluate((el) => {
    const parse = (color: string): [number, number, number, number] => {
      const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/)
      if (!m) return [0, 0, 0, 0]
      return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] ? Number(m[4]) : 1]
    }
    const fgColor = parse(getComputedStyle(el).color)
    let node: Element | null = el
    let bgColor: [number, number, number, number] = [255, 255, 255, 1]
    while (node) {
      const c = parse(getComputedStyle(node).backgroundColor)
      if (c[3] > 0) {
        bgColor = c
        break
      }
      node = node.parentElement
    }
    return {
      fg: [fgColor[0], fgColor[1], fgColor[2]] as [number, number, number],
      bg: [bgColor[0], bgColor[1], bgColor[2]] as [number, number, number],
    }
  })
  const l1 = relativeLuminance(fg)
  const l2 = relativeLuminance(bg)
  const [bright, dark] = l1 >= l2 ? [l1, l2] : [l2, l1]
  return (bright + 0.05) / (dark + 0.05)
}

test('links the label, hint and external error, and removes the error', async ({
  mount,
}) => {
  const component = await mount('ui/field/UiTextField/Default')
  const input = component.getByRole('textbox', { name: 'Station' })
  await expect(input).toHaveAccessibleDescription('Enter a station name')
  await component.getByRole('button', { name: 'Toggle error' }).click()
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(input).toHaveAccessibleDescription(
    'Enter a station name Unknown station',
  )
  await component.getByRole('button', { name: 'Toggle error' }).click()
  await expect(input).not.toHaveAttribute('aria-invalid', 'true')
  await expect(input).toHaveAccessibleDescription('Enter a station name')
})

test('edits, clears and allows an agent to change the value', async ({
  mount,
}) => {
  const component = await mount('ui/field/UiTextField/Default')
  const input = component.getByRole('textbox', { name: 'Station' })
  await input.fill('Rhine')
  await expect(component.getByTestId('value')).toHaveText('Rhine')
  await component.getByRole('button', { name: 'Clear station' }).click()
  await expect(input).toBeFocused()
  await expect(component.getByTestId('value')).toHaveText('')
  await component.getByRole('button', { name: 'Set station as agent' }).click()
  await expect(component.getByTestId('agent-result')).toHaveText('ok')
  await expect(input).toHaveValue('Delta')
  await expect(component.getByTestId('value')).toHaveText('Delta')
})

test('disables the input and clear action', async ({ mount }) => {
  const component = await mount('ui/field/UiTextField/Default', {
    disabled: true,
  })
  await expect(
    component.getByRole('textbox', { name: 'Station' }),
  ).toBeDisabled()
  await expect(
    component.getByRole('button', { name: 'Clear station' }),
  ).toHaveCount(0)
})

test('uses the density tokens', async ({ mount }) => {
  const compact = await mount('ui/field/UiTextField/Default')
  const compactHeight = await compact
    .locator('[data-slot="input-group"]')
    .evaluate((el) => el.getBoundingClientRect().height)
  const touch = await mount('ui/field/UiTextField/Default', {
    density: 'touch',
  })
  const touchHeight = await touch
    .locator('[data-slot="input-group"]')
    .evaluate((el) => el.getBoundingClientRect().height)
  expect(compactHeight).toBe(32)
  expect(touchHeight).toBeGreaterThanOrEqual(44)
})

test('retains native form validation', async ({ mount }) => {
  const component = await mount('ui/field/UiTextField/NativeValidation')
  const input = component.getByRole('textbox', { name: 'Email' })
  await component.getByRole('button', { name: 'Submit' }).click()
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(input).toHaveAccessibleDescription(/.+/)
  await input.fill('valid@example.com')
  await expect(input).not.toHaveAttribute('aria-invalid', 'true')
})

test('supports label-less aria-label, root class/style forwarding, icons and readonly', async ({
  mount,
}) => {
  const component = await mount('ui/field/UiTextField/Options')
  const filter = component.getByRole('textbox', { name: 'Quick filter' })
  await expect(filter).toHaveValue('Rhine')

  const root = component.locator('[data-name="ui-field"].custom-field-class')
  await expect(root).toHaveCount(1)
  await expect(root).toHaveCSS('max-width', '280px')

  const readonlyInput = component.getByRole('textbox', {
    name: 'Readonly code',
  })
  await expect(readonlyInput).toHaveAttribute('readonly', '')
  await expect(component.locator('.mdi-magnify')).toHaveCount(1)
  await expect(component.locator('.mdi-filter-variant')).toHaveCount(1)
  await expect(
    component.getByRole('button', { name: 'Clear filter' }),
  ).toBeVisible()
  await expect(
    component.getByRole('button', { name: 'Clear', exact: true }),
  ).toHaveCount(0)
})

test('keeps partially typed decimals in UiNumberField (#888) and interacts with all controls', async ({
  mount,
  page,
}) => {
  const component = await mount('ui/field/UiFormControls/Controls')

  // UiTextarea
  const textarea = component.getByRole('textbox', { name: 'Notes' })
  await textarea.fill('Line 1\nLine 2')
  await expect(component.getByTestId('notes')).toHaveText('Line 1\nLine 2')
  await component.getByRole('button', { name: 'Clear notes' }).click()
  await expect(component.getByTestId('notes')).toHaveText('')

  // UiNumberField partial typing (#888)
  const numberInput = component.getByRole('textbox', { name: 'Threshold' })
  await numberInput.fill('')
  await numberInput.pressSequentially('0.')
  await expect(numberInput).toHaveValue('0.')
  await numberInput.pressSequentially('0')
  await expect(numberInput).toHaveValue('0.0')
  await numberInput.pressSequentially('01')
  await expect(numberInput).toHaveValue('0.001')
  await expect(component.getByTestId('threshold')).toHaveText('0.001')

  await numberInput.fill('')
  await numberInput.pressSequentially('-')
  await expect(numberInput).toHaveValue('-')
  await numberInput.pressSequentially('2.5')
  await expect(component.getByTestId('threshold')).toHaveText('-2.5')

  await component.getByRole('button', { name: 'Increase' }).click()
  await expect(component.getByTestId('threshold')).toHaveText('-2')

  // UiCheckbox
  const checkbox = component.getByRole('checkbox', {
    name: 'Acknowledge warning',
  })
  await checkbox.click()
  await expect(component.getByTestId('checkbox')).toHaveText('true')

  // UiSwitch
  const switchEl = component.getByRole('switch', { name: 'Enable alerts' })
  await switchEl.click()
  await expect(component.getByTestId('switch')).toHaveText('false')

  // UiSlider
  const slider = component.getByRole('slider', { name: 'Opacity' })
  await slider.focus()
  await page.keyboard.press('ArrowRight')
  await expect(component.getByTestId('slider')).toHaveText('50')

  // UiFileInput
  const fileInput = component.locator('input[type="file"]')
  await fileInput.setInputFiles([
    {
      name: 'stations.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('id,name\n1,Rhine\n'),
    },
  ])
  await expect(component.getByTestId('files')).toHaveText('stations.csv')
  await component.getByRole('button', { name: /Remove stations\.csv/i }).click()
  await expect(component.getByTestId('files')).toHaveText('')

  // UiColorPicker
  const hexInput = component.getByRole('textbox', { name: 'Color value' })
  await hexInput.fill('#2196f3')
  await hexInput.press('Enter')
  await expect(component.getByTestId('color')).toHaveText('#2196f3')
})

test('maintains >= 4.5 text contrast in light and dark themes', async ({
  mount,
}) => {
  for (const theme of ['light', 'dark'] as const) {
    const component = await mount('ui/field/UiFormControls/Controls', { theme })
    const notesContrast = await contrastRatio(
      component.getByRole('textbox', { name: 'Notes' }),
    )
    const thresholdContrast = await contrastRatio(
      component.getByRole('textbox', { name: 'Threshold' }),
    )
    expect(notesContrast).toBeGreaterThanOrEqual(4.5)
    expect(thresholdContrast).toBeGreaterThanOrEqual(4.5)
  }
})

test('meets 44px touch target minimum in touch density', async ({ mount }) => {
  const component = await mount('ui/field/UiFormControls/Controls', {
    density: 'touch',
  })
  const hitHeight = (locator: Locator) =>
    locator.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      const before = getComputedStyle(el, '::before')
      const beforeH = Number.parseFloat(before.height) || 0
      return Math.max(rect.height, beforeH)
    })

  expect(
    await hitHeight(component.getByRole('button', { name: 'Clear notes' })),
  ).toBeGreaterThanOrEqual(44)
  expect(
    await hitHeight(component.getByRole('button', { name: 'Increase' })),
  ).toBeGreaterThanOrEqual(44)
})

test('validates fields via rules and UiForm and deduplicates external errors', async ({
  mount,
}) => {
  const component = await mount('ui/field/UiFormControls/ValidationForm')
  const nameInput = component.getByRole('textbox', { name: 'Name' })
  const codeInput = component.getByRole('textbox', { name: 'Code' })
  const terms = component.getByRole('checkbox', { name: 'Accept terms' })

  // Blur validation on Name
  await nameInput.focus()
  await codeInput.focus()
  await expect(nameInput).toHaveAttribute('aria-invalid', 'true')
  await expect(nameInput).toHaveAccessibleDescription(/Required/)

  // Deduplicate external 'Required' with rule 'Required'
  await component.getByRole('button', { name: 'Toggle external error' }).click()
  const nameErrors = component
    .locator('[data-name="ui-field"]')
    .first()
    .locator('[data-slot="field-error"]')
  const errorTexts = await nameErrors.allTextContents()
  expect(errorTexts.filter((t) => t === 'Required')).toHaveLength(1)
  expect(errorTexts).toContain('Server error')

  // Clear external errors, submit form -> validates submit-only fields too
  await component.getByRole('button', { name: 'Toggle external error' }).click()
  await component.getByRole('button', { name: 'Submit' }).click()
  await expect(component.getByTestId('last-submit')).toHaveText('invalid')
  await expect(codeInput).toHaveAttribute('aria-invalid', 'true')
  await expect(terms).toHaveAttribute('aria-invalid', 'true')

  // Reset validation clears errors without clearing values
  await nameInput.fill('Ab')
  await component.getByRole('button', { name: 'Reset validation' }).click()
  await expect(nameInput).not.toHaveAttribute('aria-invalid', 'true')
  await expect(nameInput).toHaveValue('Ab')

  // Fill valid values and submit
  await nameInput.fill('Rhine')
  await codeInput.fill('RH-01')
  await terms.click()
  await component.getByRole('button', { name: 'Submit' }).click()
  await expect(component.getByTestId('last-submit')).toHaveText('valid')
  await expect(component.getByTestId('form-valid')).toHaveText('true')

  // Reset form clears values and validation and leaves form validity null
  await component.getByRole('button', { name: 'Reset form' }).click()
  await expect(nameInput).toHaveValue('')
  await expect(codeInput).toHaveValue('')
  await expect(component.getByTestId('form-valid')).toHaveText('null')
})
