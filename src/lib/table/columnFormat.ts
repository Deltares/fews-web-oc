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
  const withPoint = own === 0 ? `${text}.` : text
  return withPoint + '0'.repeat(decimals - own)
}

/**
 * The zeros a value gets after it in its column, with the decimal point when
 * the value has none: ".000" for 6 in a column with three decimals. Empty
 * for a value that is shown as it is.
 */
export function getColumnPadding(
  value: number,
  decimals: number,
  limit = maxColumnDecimals,
): string {
  return formatColumnValue(value, decimals, limit).slice(String(value).length)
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
  /**
   * A value has the mark of a flag: its line and shape need room. A comment
   * is a corner of the cell and needs none.
   */
  hasFlagMark: boolean
  /**
   * The fewest characters before the decimal point of a value with the mark
   * of a flag: such a value is that much shorter than the longest one, and
   * that much further from the line of its flag. Undefined without one.
   */
  shortestFlaggedLength?: number
  /** A cell has the pencil of a saved change, which needs room */
  hasEditMark: boolean
}

export const emptyColumnFormat: ColumnFormat = {
  decimals: 0,
  wholeLength: 1,
  rawLength: 0,
  valueLength: 1,
  hasFlagMark: false,
  hasEditMark: false,
}

/** The lengths of one value: of its whole part, or of the value as it is */
function measureValue(value: number, limit: number) {
  const text = String(value)
  const decimals = countDecimals(value, limit)
  if (decimals === undefined) {
    return { decimals: 0, wholeLength: 0, rawLength: text.length }
  }
  // Without the decimals and their point
  const wholeLength = decimals === 0 ? text.length : text.length - decimals - 1
  return { decimals, wholeLength, rawLength: 0 }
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
  let { decimals, wholeLength, rawLength } = previous
  let { hasFlagMark, hasEditMark, shortestFlaggedLength } = previous

  for (const row of rows) {
    const datum = row[seriesId]
    if (!datum || datum instanceof Date) continue

    const hasValue = hasCellValue(datum)
    const isFlagged = getCellMarkShape(datum) !== undefined
    hasFlagMark ||= isFlagged
    hasEditMark ||= isEditedCell(datum)
    if (!hasValue) continue

    const value = measureValue(datum.y as number, limit)
    decimals = Math.max(decimals, value.decimals)
    wholeLength = Math.max(wholeLength, value.wholeLength)
    rawLength = Math.max(rawLength, value.rawLength)
    // Of the values that are padded to the decimals of the column
    if (isFlagged && value.rawLength === 0) {
      shortestFlaggedLength = Math.min(
        shortestFlaggedLength ?? value.wholeLength,
        value.wholeLength,
      )
    }
  }

  // With decimals also their point
  const paddedLength = wholeLength + (decimals > 0 ? decimals + 1 : 0)
  return {
    decimals,
    wholeLength,
    rawLength,
    valueLength: Math.max(rawLength, paddedLength),
    hasFlagMark,
    hasEditMark,
    shortestFlaggedLength,
  }
}
