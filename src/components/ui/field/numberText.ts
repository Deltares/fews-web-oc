/**
 * Reads the text of a number field as strictly as the field writes it: the
 * decimal sign of its locale, and group separators only where the field puts
 * them, or none at all. Any other text is not a number; nothing is guessed.
 */
export type NumberText =
  { kind: 'empty' } | { kind: 'number'; value: number } | { kind: 'invalid' }

export interface NumberTextFormat {
  read: (text: string) => NumberText
  write: (value: number) => string
  /** Whether the format has no decimals */
  wholeNumbers: boolean
}

const affixTypes = new Set(['currency', 'percentSign', 'unit', 'literal'])

/** Full-width text of an input method, spaces and minus signs that look alike */
function normalize(text: string): string {
  return text
    .replaceAll(/[\uff01-\uff5e]/g, (char) =>
      String.fromCodePoint(char.codePointAt(0)! - 0xfee0),
    )
    .replaceAll(/[\u061c\u200e\u200f]/g, '')
    .replaceAll(/\s/g, ' ')
    .replaceAll('\u2212', '-')
    .replaceAll('\u2019', "'")
    .trim()
}

export function createNumberTextFormat(
  locale: string,
  format?: Intl.NumberFormatOptions,
): NumberTextFormat {
  const formatter = new Intl.NumberFormat(locale, format)
  const options = formatter.resolvedOptions()
  const wholeNumbers = options.maximumFractionDigits === 0
  const isPercent = options.style === 'percent'

  // Only digits and group separators, to see where the field groups
  const integers = new Intl.NumberFormat(locale, {
    useGrouping: options.useGrouping,
    maximumFractionDigits: 0,
  })
  const plainDigits = new Intl.NumberFormat(locale, { useGrouping: false })
  const digits = Array.from({ length: 10 }, (_, digit) =>
    plainDigits.format(digit),
  )
  const decimalSign = normalize(
    new Intl.NumberFormat(locale, { minimumFractionDigits: 1 })
      .formatToParts(0.5)
      .find((part) => part.type === 'decimal')?.value ?? '.',
  )
  const toLatinDigits = (text: string) =>
    [...normalize(text)]
      .map((char) => {
        const digit = digits.indexOf(char)
        return digit === -1 ? char : String(digit)
      })
      .join('')

  // The currency, unit or percent sign the field shows with the number, for
  // each plural form; the longest first, as "m" is also the start of "mm"
  const affixes = new Set(
    [1, 2, 3, 11, 100, -1]
      .flatMap((value) => formatter.formatToParts(value))
      .filter((part) => affixTypes.has(part.type))
      .map((part) => normalize(part.value))
      .filter(Boolean)
      .sort((a, b) => b.length - a.length),
  )
  function withoutAffixes(text: string): string {
    let rest = text
    for (const affix of affixes) {
      if (rest.startsWith(affix)) rest = rest.slice(affix.length)
      else if (rest.endsWith(affix)) rest = rest.slice(0, -affix.length)
      else if (/^[+-]/.test(rest) && rest.slice(1).startsWith(affix)) {
        rest = rest[0] + rest.slice(1 + affix.length)
      }
      rest = rest.trim()
    }
    return rest
  }

  /** The digits, or undefined with a group separator in another place */
  function readInteger(text: string): string | undefined {
    if (/^\d*$/.test(text)) return text
    const integerDigits = text.replaceAll(/\D/g, '')
    if (!integerDigits) return undefined
    const grouped = toLatinDigits(integers.format(BigInt(integerDigits)))
    return grouped === text ? integerDigits : undefined
  }

  function read(text: string): NumberText {
    const plain = toLatinDigits(text)
    if (plain === '') return { kind: 'empty' }

    const unsigned = withoutAffixes(plain)
    const sign = /^[+-]/.exec(unsigned)?.[0] ?? ''
    const [integer, fraction, ...rest] = unsigned
      .slice(sign.length)
      .split(decimalSign)
    if (rest.length || (fraction !== undefined && wholeNumbers)) {
      return { kind: 'invalid' }
    }
    if (!/^\d*$/.test(fraction ?? '')) return { kind: 'invalid' }

    const integerDigits = readInteger(integer)
    if (integerDigits === undefined || !(integerDigits || fraction)) {
      return { kind: 'invalid' }
    }

    const value = Number(
      `${sign}${integerDigits || '0'}.${fraction || '0'}${isPercent ? 'e-2' : ''}`,
    )
    return Number.isFinite(value)
      ? { kind: 'number', value }
      : { kind: 'invalid' }
  }

  return { read, write: (value) => formatter.format(value), wholeNumbers }
}
