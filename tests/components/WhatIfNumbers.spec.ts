import { expect, test, type Page } from '@playwright/test'

const template = {
  id: 'template',
  name: 'Template',
  properties: [
    { id: 'level', type: 'number', name: 'Level', defaultValue: 2.5 },
    {
      id: 'gate',
      type: 'number',
      name: 'Gate',
      defaultValue: 30,
      minValue: 20,
      maxValue: 50,
    },
    { id: 'members', type: 'integer', name: 'Members', defaultValue: 3000 },
  ],
}

/** Answers every request itself; gives the properties that were posted */
async function mockWebservice(page: Page) {
  const posted: Record<string, unknown>[] = []
  await page.route('**/test-fews/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() === 'POST') {
      if (url.pathname.includes('whatifscenarios')) {
        const text = `${decodeURIComponent(url.search)}${request.postData() ?? ''}`
        posted.push({ text })
        return route.fulfill({ json: { id: 'scenario' } })
      }
      return route.fulfill({ body: 'task' })
    }
    if (url.pathname.includes('whatiftemplates')) {
      return route.fulfill({ json: { whatIfTemplates: [template] } })
    }
    if (url.pathname.includes('whatifscenarios')) {
      return route.fulfill({ json: { whatIfScenarioDescriptors: [] } })
    }
    if (url.pathname.includes('forecasttimes')) {
      return route.fulfill({
        json: {
          selectedTimeZero: '2026-01-01T00:00:00Z',
          previousTimeZeros: [],
          nextTimeZeros: [],
          valid: true,
        },
      })
    }
    return route.fulfill({ status: 404 })
  })
  return posted
}

const submitLabel: Record<string, string> = {
  'en-GB': 'Submit',
  de: 'Absenden',
}

for (const { locale, right, wrong, message } of [
  {
    locale: 'en-GB',
    right: '12.5',
    wrong: ['12,5', '1,234', '0x30', '1e3'],
    message: 'Not a number. Write it like 1234.5',
  },
  {
    locale: 'de',
    right: '12,5',
    wrong: ['12.5', '1.234', '0x30', '1e3'],
    message: 'Keine Zahl. Schreibweise: 1234,5',
  },
]) {
  test(`a scenario gets the number that was typed, in ${locale}`, async ({
    mount,
    page,
  }) => {
    const posted = await mockWebservice(page)
    const component = await mount('tasksdisplay/WhatIfDisplay/Default', {
      locale,
    })
    const level = component.getByRole('textbox', { name: 'Level*' })
    const submit = component.getByRole('button', { name: submitLabel[locale] })
    await expect(level).toHaveValue(locale === 'de' ? '2,5' : '2.5')
    await expect(submit).toBeEnabled()

    for (const text of wrong) {
      await level.fill('')
      await level.pressSequentially(text)
      // Blocked from the first moment, also before the field is left
      await expect(submit).toBeDisabled()
      await level.blur()
      await expect(level).toHaveValue(text)
      await expect(level).toHaveAttribute('aria-invalid', 'true')
      await expect(level).toHaveAccessibleDescription(message)
      await expect(submit).toBeDisabled()
    }

    await level.fill('')
    await level.pressSequentially(right)
    await level.blur()
    await expect(level).toHaveValue(right)
    await expect(level).not.toHaveAttribute('aria-invalid', 'true')

    // Out of range is an error, not another number
    const gate = component.getByRole('textbox', { name: 'Gate*' })
    await gate.fill('5')
    await gate.blur()
    await expect(gate).toHaveValue('5')
    await expect(gate).toHaveAttribute('aria-invalid', 'true')
    await expect(submit).toBeDisabled()
    await gate.fill('20')

    const members = component.getByRole('textbox', { name: 'Members*' })
    await members.fill(right)
    await members.blur()
    await expect(members).toHaveValue(right)
    await expect(members).toHaveAccessibleDescription(/1234$/)
    await expect(submit).toBeDisabled()
    await members.fill('4000')

    await submit.click()
    await expect.poll(() => posted.length).toBe(1)
    const sent = String(posted[0].text)
    expect(sent).toMatch(/"?level"?[^,}]*[:=]"?12\.5\b/)
    expect(sent).toMatch(/"?gate"?[^,}]*[:=]"?20\b/)
    expect(sent).toMatch(/"?members"?[^,}]*[:=]"?4000\b/)
  })
}

for (const locale of ['en-GB', 'de']) {
  test(`a number edited in place is sent as shown, in ${locale}`, async ({
    mount,
    page,
  }) => {
    const posted = await mockWebservice(page)
    const component = await mount('tasksdisplay/WhatIfDisplay/Default', {
      locale,
    })
    const members = component.getByRole('textbox', { name: 'Members*' })
    const level = component.getByRole('textbox', { name: 'Level*' })
    await expect(level).toHaveValue(locale === 'de' ? '2,5' : '2.5')
    for (const [input, digit] of [
      [members, '4'],
      [level, '7'],
    ] as const) {
      await input.click()
      await input.press('Home')
      await input.press('Delete')
      await input.press(digit)
    }
    await expect(members).toHaveValue('4000')
    await expect(level).toHaveValue(locale === 'de' ? '7,5' : '7.5')

    await component.getByRole('button', { name: submitLabel[locale] }).click()
    await expect.poll(() => posted.length).toBe(1)
    const sent = String(posted[0].text)
    expect(sent).toMatch(/"?level"?[^,}]*[:=]"?7\.5\b/)
    expect(sent).toMatch(/"?members"?[^,}]*[:=]"?4000\b/)
  })
}
