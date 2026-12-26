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

/** The text with | for the cursor */
const cursor = (input: Locator) =>
  input.evaluate((element: HTMLInputElement) => {
    const { value, selectionStart } = element
    return `${value.slice(0, selectionStart!)}|${value.slice(selectionStart!)}`
  })

for (const locale of ['en-GB', 'de']) {
  test(`the cursor stays while editing inside a number, in ${locale}`, async ({
    mount,
    page,
  }) => {
    // Written in English, for both languages
    const text = (english: string) =>
      locale === 'de'
        ? english.replaceAll(/[.,]/g, (sign) => (sign === '.' ? ',' : '.'))
        : english
    const component = await mount(story, { locale })
    const plain = component.getByRole('textbox', { name: 'Plain' })
    const press = async (key: string, expected: string) => {
      await page.keyboard.press(key)
      // After the field and ui-sdk had their updates
      await page.evaluate(() => new Promise(requestAnimationFrame))
      expect(await cursor(plain)).toBe(text(expected))
    }
    const stored = (value: number) =>
      expect.poll(async () => (await values(component)).Plain).toBe(value)

    // With group separators
    await plain.click()
    await press('Home', '|1,234.5')
    await press('Delete', '|,234.5')
    await press('3', '3|,234.5')
    await stored(3234.5)
    await press('ArrowRight', '3,|234.5')
    await press('Delete', '3,|34.5')
    await press('0', '3,0|34.5')
    await stored(3034.5)

    // Without: leading zeros, and a decimal sign at either end
    await plain.fill('3000')
    await press('Home', '|3000')
    await press('Delete', '|000')
    await press('4', '4|000')
    await stored(4000)
    await plain.fill(text('2.5'))
    await press('Home', '|2.5')
    await press('Delete', '|.5')
    await press('7', '7|.5')
    await stored(7.5)
    await press('ArrowRight', '7.|5')
    await press('ArrowRight', '7.5|')
    await press('Backspace', '7.|')
    await press('ArrowLeft', '7|.')
    await press('0', '70|.')
    await stored(70)

    // In the middle, and over a selection
    await plain.fill('105')
    await press('Home', '|105')
    await press('Delete', '|05')
    await press('2', '2|05')
    await press('Delete', '2|5')
    await press('Shift+ArrowRight', '2|5')
    await press('0', '20|')
    await press('7', '207|')
    await stored(207)

    // Undo goes back through the typed text
    await plain.fill('')
    await page.keyboard.type('105')
    await press('Home', '|105')
    await press('Delete', '|05')
    await page.keyboard.press('ControlOrMeta+z')
    await expect(plain).toHaveValue('105')
    await stored(105)

    // Steps go from the edited text, whatever it looks like
    await plain.fill('007')
    await page.keyboard.press('ArrowUp')
    await expect(plain).toHaveValue('8')
    await stored(8)
    await plain.fill(text('5.'))
    await component
      .getByRole('button', { name: /Increase|Erhöhen/ })
      .first()
      .click()
    await stored(6)
    await expect(plain).toHaveValue('6')
  })

  test(`composed text stays as it is, in ${locale}`, async ({
    mount,
    page,
  }) => {
    const component = await mount(story, { locale })
    const plain = component.getByRole('textbox', { name: 'Plain' })
    await plain.fill('')
    const client = await page.context().newCDPSession(page)
    for (const text of ['１', '１２']) {
      await client.send('Input.imeSetComposition', {
        text,
        selectionStart: text.length,
        selectionEnd: text.length,
      })
      await expect(plain).toHaveValue(text)
    }
    await client.send('Input.insertText', { text: '１２' })
    await expect(plain).toHaveValue('１２')
    await expect.poll(async () => (await values(component)).Plain).toBe(12)
    await plain.blur()
    await expect(plain).toHaveValue('12')
    expect((await values(component)).Plain).toBe(12)
  })
}

test('a replaced text does not come back', async ({ mount }) => {
  const component = await mount(story)
  const plain = component.getByRole('textbox', { name: 'Plain' })
  await plain.fill('abc')
  await plain.blur()
  await plain.fill('007')
  await plain.blur()
  await expect(plain).toHaveValue('7')
  await plain.press('ArrowUp')
  await expect(plain).toHaveValue('8')

  await plain.fill('9007199254740993')
  await plain.blur()
  await expect(plain).toHaveAccessibleDescription(
    'Too many digits to store this number exactly',
  )
  await expect.poll(async () => (await values(component)).Plain).toBe(8)
})
