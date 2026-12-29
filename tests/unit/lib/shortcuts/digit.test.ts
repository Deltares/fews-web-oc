// @vitest-environment jsdom
import { describe, expect, it } from 'vite-plus/test'
import { pressedDigit } from '@/lib/shortcuts/digit'

const press = (key: string, code: string, init: KeyboardEventInit = {}) =>
  pressedDigit(new KeyboardEvent('keydown', { key, code, ...init }))

describe('pressedDigit', () => {
  it('takes the digit that is typed', () => {
    expect(press('3', 'Digit3')).toBe('3')
    expect(press('7', 'Numpad7')).toBe('7')
    // French AZERTY types digits with Shift
    expect(press('1', 'Digit1', { shiftKey: true })).toBe('1')
  })

  it.each([
    ['&', '1'],
    ['é', '2'],
    ['"', '3'],
    ["'", '4'],
    ['(', '5'],
    ['-', '6'],
    ['è', '7'],
    ['_', '8'],
    ['ç', '9'],
    ['à', '0'],
  ])('takes the digit key that types %s on AZERTY', (key, digit) => {
    expect(press(key, `Digit${digit}`)).toBe(digit)
  })

  it('takes only a typed digit when the place of the key is not used', () => {
    const event = (key: string) =>
      new KeyboardEvent('keydown', { key, code: 'Digit8' })
    expect(pressedDigit(event('_'), { byPlace: false })).toBeUndefined()
    expect(pressedDigit(event('8'), { byPlace: false })).toBe('8')
  })

  it('leaves a character of Shift', () => {
    expect(press('!', 'Digit1', { shiftKey: true })).toBeUndefined()
    expect(press('@', 'Digit2', { shiftKey: true })).toBeUndefined()
  })

  it.each([
    { ctrlKey: true },
    { metaKey: true },
    { altKey: true },
    { ctrlKey: true, altKey: true },
    { modifierAltGraph: true },
  ])('leaves a key with a modifier %o', (init) => {
    expect(press('{', 'Digit4', init)).toBeUndefined()
  })

  it('leaves a character that is a shortcut', () => {
    expect(press('?', 'Digit1')).toBeUndefined()
    expect(press('#', 'Digit3')).toBeUndefined()
  })

  it('leaves other keys', () => {
    expect(press('a', 'KeyA')).toBeUndefined()
    expect(press('&', 'Minus')).toBeUndefined()
    expect(press('Backspace', 'Backspace')).toBeUndefined()
  })
})
