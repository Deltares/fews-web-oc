import { describe, expect, it } from 'vite-plus/test'
import {
  isInvalidValue,
  isSameValueInput,
  readValueInput,
  toCellValue,
  toValueText,
} from './valueInput'

describe('the text of a field for a value', () => {
  it.each([
    ['12.5', 12.5],
    ['12', 12],
    ['-3', -3],
    ['+3', 3],
    ['.5', 0.5],
    ['5.', 5],
    ['0', 0],
    ['1e3', 1000],
    ['1E-2', 0.01],
    ['  7.25 ', 7.25],
  ])('reads %j as the number %d', (text, value) => {
    expect(readValueInput(text)).toEqual({ kind: 'number', value })
  })

  it.each(['', '   ', '\t'])('reads %j as no value', (text) => {
    expect(readValueInput(text)).toEqual({ kind: 'empty' })
  })

  it.each([
    '12,5',
    '1.000,5',
    '1,000.5',
    '12abc',
    'abc',
    '1 000',
    '-',
    '+',
    '.',
    '1e',
    '1.2.3',
    '--1',
    'Infinity',
    'NaN',
    '0x10',
    '1e999',
    '12.5 m',
  ])('does not read %j as a number', (text) => {
    expect(readValueInput(text)).toEqual({ kind: 'invalid' })
  })

  it('knows text that could not be read from a value', () => {
    expect(isInvalidValue('12,5')).toBe(true)
    expect(isInvalidValue(12.5)).toBe(false)
    expect(isInvalidValue('')).toBe(false)
    expect(isInvalidValue('  ')).toBe(false)
    expect(isInvalidValue(null)).toBe(false)
    expect(isInvalidValue(undefined)).toBe(false)
  })

  it('shows a value as it is, and nothing for no value', () => {
    expect(toValueText(12.5)).toBe('12.5')
    expect(toValueText('12,5')).toBe('12,5')
    expect(toValueText(null)).toBe('')
    expect(toValueText(undefined)).toBe('')
  })

  it('keeps what is typed while it stands for the value', () => {
    // "12.50" is not rewritten to "12.5" while it is typed
    expect(isSameValueInput('12.50', 12.5)).toBe(true)
    expect(isSameValueInput(' 12.5', 12.5)).toBe(true)
    expect(isSameValueInput('12.5', 13)).toBe(false)
    expect(isSameValueInput('', null)).toBe(true)
    expect(isSameValueInput('', 3)).toBe(false)
    expect(isSameValueInput('12,5', '12,5')).toBe(true)
    expect(isSameValueInput('12,5', 12)).toBe(false)
  })

  it('gives the cell the number, nothing, or the text that is not a number', () => {
    expect(toCellValue(' 12.5')).toBe(12.5)
    expect(toCellValue('  ')).toBe('')
    expect(toCellValue('12,5')).toBe('12,5')
    expect(toCellValue('1.000,5')).toBe('1.000,5')
  })
})
