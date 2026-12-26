/**
 * What a field for a value holds: nothing, a number, or text that is not a
 * number. Nothing is converted or guessed: "12,5" is not 12 and not 12.5.
 */
export type ValueInput =
  { kind: 'empty' } | { kind: 'number'; value: number } | { kind: 'invalid' }

/**
 * A number with a point for decimals: digits, at most one point, a sign in
 * front and a power of ten ("1e3") as JavaScript writes them. No comma, no
 * spaces or other signs between the digits, and not "Infinity" or "0x10".
 */
const numberPattern = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i

/** Reads the text of a field. Spaces around the text do not count. */
export function readValueInput(text: string): ValueInput {
  const trimmed = text.trim()
  if (trimmed === '') return { kind: 'empty' }
  if (!numberPattern.test(trimmed)) return { kind: 'invalid' }
  const value = Number(trimmed)
  return Number.isFinite(value)
    ? { kind: 'number', value }
    : { kind: 'invalid' }
}

/**
 * Whether the value of a cell that is edited is text that is not a number.
 * A field gives a number for a number and nothing for an empty field; text
 * is only what could not be read.
 */
export function isInvalidValue(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

/** What the field shows for the value of a cell */
export function toValueText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return typeof value === 'string' ? value : String(value)
}

/** Whether the text of a field stands for the value of the cell */
export function isSameValueInput(text: string, value: unknown): boolean {
  const input = readValueInput(text)
  if (input.kind === 'empty') {
    return value === null || value === undefined || value === ''
  }
  return input.kind === 'number' ? value === input.value : value === text
}

/**
 * The value of a cell for the text of its field: the number, '' for an
 * empty field, or the text itself when it is not a number.
 */
export function toCellValue(text: string): number | string {
  const input = readValueInput(text)
  if (input.kind === 'number') return input.value
  return input.kind === 'empty' ? '' : text
}
