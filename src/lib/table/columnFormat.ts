import { getCellMarkShape, hasCellValue, isEditedCell } from './cellMark'
import type { TableData } from './tableData'

/**
 * Values with more decimals than this are not padded to: such a number is
 * the noise of a calculation, like 0.30000000000000004, or a precision that
 * would make every cell of the column long. The cell itself shows its value
 * as it is.
 */
export const maxColumnDecimals = 6

/**
 * The number of decimals a value is written with. Undefined for a value in
 * exponent notation, such as 1e-7 or 1.5e+21, and for one with more decimals
 * than `limit`: these are shown as they are.
 */
export function countDecimals(
  value: number,
  limit = maxColumnDecimals,
): number | undefined {
  const text = String(value)
  if (text.includes('e')) return undefined
  const point = text.indexOf('.')
  if (point < 0) return 0
  const decimals = text.length - point - 1
  return decimals <= limit ? decimals : undefined
}

/**
 * A value with the decimals of its column: "6.4" becomes "6.400". Zeros are
 * added to the text of the number, so no digit is ever rounded away. A value
 * that has no plain number of decimals, see {@link countDecimals}, or more
 * decimals than the column, is given as it is.
 */
export function formatColumnValue(
  value: number,
  decimals: number,
  limit = maxColumnDecimals,
): string {
  const text = String(value)
  const own = countDecimals(value, limit)
  if (own === undefined || own >= decimals || !Number.isFinite(value)) {
    return text
  }
  return `${own === 0 ? `${text}.` : text}${'0'.repeat(decimals - own)}`
}

export interface ColumnFormat {
  /** The most decimals of the values of the column, at most the limit */
  decimals: number
  /** The most characters before the decimal point, the minus sign included */
  wholeLength: number
  /** The most characters of a value that is shown as it is */
  rawLength: number
  /** The number of characters of the longest value as it is shown */
  valueLength: number
  /** The most marks a cell has before its value: flag, comment, edited */
  markCount: number
}

export const emptyColumnFormat: ColumnFormat = {
  decimals: 0,
  wholeLength: 1,
  rawLength: 0,
  valueLength: 1,
  markCount: 0,
}

/**
 * How the values of a series are shown in its column, from the rows that are
 * loaded. With `previous` the format only grows: a column does not get fewer
 * decimals or narrower when other rows are loaded, so it does not jump while
 * the table is used.
 */
export function getColumnFormat(
  rows: readonly TableData[],
  seriesId: string,
  previous: ColumnFormat = emptyColumnFormat,
  limit = maxColumnDecimals,
): ColumnFormat {
  let { decimals, wholeLength, rawLength, markCount } = previous

  for (const row of rows) {
    const datum = row[seriesId]
    if (!datum || datum instanceof Date) continue

    const hasValue = hasCellValue(datum)
    const marks =
      (getCellMarkShape(datum) ? 1 : 0) +
      (datum.comment ? 1 : 0) +
      (!hasValue && isEditedCell(datum) ? 1 : 0)
    if (marks > markCount) markCount = marks
    if (!hasValue) continue

    const value = datum.y as number
    const text = String(value)
    const own = countDecimals(value, limit)
    if (own === undefined) {
      if (text.length > rawLength) rawLength = text.length
      continue
    }
    if (own > decimals) decimals = own
    const whole = own === 0 ? text.length : text.length - own - 1
    if (whole > wholeLength) wholeLength = whole
  }

  // With decimals also their point
  const paddedLength = wholeLength + (decimals > 0 ? decimals + 1 : 0)
  return {
    decimals,
    wholeLength,
    rawLength,
    valueLength: Math.max(rawLength, paddedLength),
    markCount,
  }
}
