import { describe, expect, test } from 'vite-plus/test'
import { createNumberTextFormat } from '@/components/ui/field/numberText'

const plain = { maximumFractionDigits: 20, useGrouping: false }
const whole = { maximumFractionDigits: 0 }

function read(
  text: string,
  locale: string,
  format?: Intl.NumberFormatOptions,
): number | string {
  const result = createNumberTextFormat(locale, format).read(text)
  return result.kind === 'number' ? result.value : result.kind
}

describe('reads what the field writes', () => {
  const values = [0, 7, -2.5, 0.125, 999, 1000, 1234.5, -9876543.21]
  const formats: (Intl.NumberFormatOptions | undefined)[] = [
    undefined,
    plain,
    { style: 'percent', maximumFractionDigits: 5 },
    { style: 'currency', currency: 'EUR', maximumFractionDigits: 3 },
    { style: 'unit', unit: 'meter' },
  ]
  test.each([
    'en-GB',
    'en-US',
    'de',
    'de-CH',
    'fr',
    'nl',
    'es',
    'en-IN',
    'ar-EG',
  ])('in %s', (locale) => {
    for (const format of formats) {
      const { write } = createNumberTextFormat(locale, format)
      for (const value of values) {
        expect(read(write(value), locale, format), write(value)).toBe(value)
      }
    }
    const { write } = createNumberTextFormat(locale, whole)
    expect(read(write(1234567), locale, whole)).toBe(1234567)
  })
})

test.each([
  // text, English and German field with groups, English and German without
  ['12.5', 12.5, 'invalid', 12.5, 'invalid'],
  ['12,5', 'invalid', 12.5, 'invalid', 12.5],
  ['1,234', 1234, 1.234, 'invalid', 1.234],
  ['1.234', 1.234, 1234, 1.234, 'invalid'],
  ['1,234.5', 1234.5, 'invalid', 'invalid', 'invalid'],
  ['1.234,5', 'invalid', 1234.5, 'invalid', 'invalid'],
  ['1234567', 1234567, 1234567, 1234567, 1234567],
  ['1,234567', 'invalid', 1.234567, 'invalid', 1.234567],
  ['0,123', 'invalid', 0.123, 'invalid', 0.123],
])('%s', (text, en, de, enPlain, dePlain) => {
  expect(read(text, 'en-GB')).toBe(en)
  expect(read(text, 'de')).toBe(de)
  expect(read(text, 'en-GB', plain)).toBe(enPlain)
  expect(read(text, 'de', plain)).toBe(dePlain)
})

test.each(['en-GB', 'de'])('nothing is guessed in %s', (locale) => {
  for (const text of [
    '0x30',
    '1e3',
    'Infinity',
    'NaN',
    '1 000',
    '12abc',
    '5-',
    '--5',
    '+-5',
    '1..5',
    '1,,5',
    '-',
    '.',
    ',',
    '5 %',
    '5²',
    '9'.repeat(400),
  ]) {
    expect(read(text, locale), text).toBe('invalid')
  }
  expect(read('', locale)).toBe('empty')
  expect(read('  ', locale)).toBe('empty')
  expect(read(' +7 ', locale)).toBe(7)
  expect(read('\u22127', locale)).toBe(-7)
  // Full-width digits of an input method
  expect(read('１２', locale)).toBe(12)
})

test('a field for whole numbers has no decimal sign', () => {
  expect(read('12.5', 'en-GB', whole)).toBe('invalid')
  expect(read('12,5', 'de', whole)).toBe('invalid')
  expect(read('1.234', 'de', whole)).toBe(1234)
})

test('a number that can not be stored exactly is not another number', () => {
  const plainText = createNumberTextFormat('en-GB', plain)
  for (const text of ['9007199254740993', '0.12345678901234567891']) {
    expect(plainText.read(text)).toEqual({
      kind: 'invalid',
      hasTooManyDigits: true,
    })
  }
  for (const [text, value] of [
    ['9007199254740992', 9007199254740992],
    ['100000000000000000000000', 1e23],
    ['0.0000001', 1e-7],
    ['0.30000000000000004', 0.1 + 0.2],
    ['-001.500', -1.5],
    ['000', 0],
  ] as const) {
    expect(plainText.read(text)).toEqual({ kind: 'number', value })
  }
})
