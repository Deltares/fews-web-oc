import { expect, type Locator } from '@playwright/test'

const names = ['year', 'month', 'day', 'hour', 'minute', 'second']
const part = (field: Locator, name: string) =>
  field.getByRole('spinbutton', { name, exact: true })

/** Types `2026-12-20T14:00` in a date field, part by part */
export async function typeDate(field: Locator, text: string) {
  for (const [index, value] of text.split(/[-T:]/).entries()) {
    await part(field, names[index]).focus()
    await field.page().keyboard.type(value)
  }
}

export async function leaveDate(field: Locator) {
  await field.locator('input:focus').blur()
}

/** What a date field shows, as `2026-12-20T14:00` */
export async function expectDate(field: Locator, text: string) {
  for (const [index, value] of text.split(/[-T:]/).entries()) {
    await expect(part(field, names[index])).toHaveValue(value)
  }
}
