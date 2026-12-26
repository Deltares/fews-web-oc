import { expect, test, type Locator } from '@playwright/test'

const story = 'ui/field/UiFormControls/NumberFields'
const values = async (component: Locator) =>
  JSON.parse((await component.getByTestId('values').textContent()) ?? '{}')

for (const { locale, shown, typed, wrong, percent } of [
  {
    locale: 'en-GB',
    shown: '1,234.5',
    typed: '2,345.25',
    wrong: ['12,5', '1.234,5', '1e3'],
    percent: '12.5%',
  },
  {
    locale: 'de',
    shown: '1.234,5',
    typed: '2.345,25',
    wrong: ['12.5', '1,234.5', '1e3'],
    percent: '12,5 %',
  },
]) {
  test(`reads what it shows and nothing else in ${locale}`, async ({
    mount,
  }) => {
    const component = await mount(story, { locale })
    const plain = component.getByRole('textbox', { name: 'Plain' })
    await expect(plain).toHaveValue(shown)

    // Left alone, and typed as it is shown
    await plain.focus()
    await plain.blur()
    expect((await values(component)).Plain).toBe(1234.5)
    await plain.fill('')
    await plain.pressSequentially(shown)
    await plain.blur()
    await expect(plain).toHaveValue(shown)
    await expect(plain).not.toHaveAttribute('aria-invalid', 'true')
    await expect.poll(async () => (await values(component)).Plain).toBe(1234.5)
    await plain.fill(typed)
    await plain.press('Enter')
    await expect(plain).toHaveValue(typed)
    await expect.poll(async () => (await values(component)).Plain).toBe(2345.25)

    // Other text stays, and the value is what it was
    for (const text of wrong) {
      await plain.fill('')
      await plain.fill(typed)
      await plain.press('Enter')
      await plain.press('ControlOrMeta+a')
      await plain.pressSequentially(text)
      await plain.blur()
      await expect(plain).toHaveValue(text)
      await expect(plain).toHaveAccessibleDescription(
        new RegExp(shown.replace('.', '\\.')),
      )
      await expect
        .poll(async () => (await values(component)).Plain)
        .toBe(2345.25)
    }
    // There is nothing to step from
    await plain.press('ArrowUp')
    await expect(plain).toHaveValue(wrong.at(-1)!)
    await plain.fill('')
    await plain.blur()
    await expect(plain).not.toHaveAttribute('aria-invalid', 'true')
    expect((await values(component)).Plain).toBeNull()

    const share = component.getByRole('textbox', { name: 'Share' })
    await share.fill(percent)
    await share.blur()
    await expect.poll(async () => (await values(component)).Share).toBe(0.125)
  })
}

test('steps, limits, wheel and paste', async ({ mount, page }) => {
  const component = await mount(story)
  const plain = component.getByRole('textbox', { name: 'Plain' })
  const isPlain = (value: number) =>
    expect.poll(async () => (await values(component)).Plain).toBe(value)

  // From what is typed, before the field is left
  await plain.fill('41')
  await plain.press('ArrowUp')
  await expect(plain).toHaveValue('42')
  await plain.press('PageUp')
  await isPlain(52)
  await plain.press('End')
  await expect(plain).toHaveValue('5,000')

  // Out of range goes to the limit when the field is left, or stepped
  await plain.fill('6000')
  await plain.blur()
  await expect(plain).toHaveValue('5,000')
  await plain.fill('6000')
  await plain.press('ArrowUp')
  await expect(plain).toHaveValue('5,000')
  await isPlain(5000)

  await plain.fill('10')
  await plain.hover()
  await page.mouse.wheel(0, -100)
  await expect.poll(async () => (await values(component)).Plain).not.toBe(10)

  await plain.fill('12,5')
  await plain.press('ControlOrMeta+a')
  await plain.press('ControlOrMeta+x')
  await plain.press('ControlOrMeta+v')
  await plain.press('Enter')
  await expect(plain).toHaveValue('12,5')
  await expect(plain).toHaveAttribute('aria-invalid', 'true')

  const increase = component.getByRole('button', { name: 'Increase' })
  await component.getByRole('textbox', { name: 'Days' }).fill('7')
  await increase.nth(1).click()
  await expect.poll(async () => (await values(component)).Days).toBe(8)
})

test('a typed number is not rounded to the step', async ({ mount }) => {
  const component = await mount(story)
  const limit = component.getByRole('textbox', { name: 'Limit' })
  await limit.fill('5000')
  await limit.blur()
  await expect(limit).toHaveValue('5,000')
  await expect.poll(async () => (await values(component)).Limit).toBe(5000)

  const plain = component.getByRole('textbox', { name: 'Plain' })
  await plain.fill('0.12345')
  await plain.blur()
  await expect(plain).toHaveValue('0.12345')
  await expect.poll(async () => (await values(component)).Plain).toBe(0.12345)

  const days = component.getByRole('textbox', { name: 'Days' })
  await days.fill('1.5')
  await days.blur()
  await expect(days).toHaveValue('1.5')
  await expect(days).toHaveAccessibleDescription(
    'Not a whole number. Write it like 1,234',
  )
  await expect.poll(async () => (await values(component)).Days).toBe(2)
})
