import { parseNumber } from '@ui-sdk/core/number'

/** Reads and writes the text of a number field in its locale and format */
export type NumberText =
  { kind: 'empty' } | { kind: 'number'; value: number } | { kind: 'invalid' }

export interface NumberTextFormat {
  read: (text: string) => NumberText
  write: (value: number) => string
  /** Whether the format has no decimals */
  wholeNumbers: boolean
}

export function createNumberTextFormat(
  locale: string,
  format?: Intl.NumberFormatOptions,
): NumberTextFormat {
  const formatter = new Intl.NumberFormat(locale, format)

  function read(text: string): NumberText {
    if (text.trim() === '') return { kind: 'empty' }
    const value = parseNumber(text, locale, format)
    return value === null ? { kind: 'invalid' } : { kind: 'number', value }
  }

  return {
    read,
    write: (value) => formatter.format(value),
    wholeNumbers: formatter.resolvedOptions().maximumFractionDigits === 0,
  }
}
