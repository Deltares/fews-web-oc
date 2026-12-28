const SEPARATOR = ' | '
// A cell that is longer does not widen its column, so that one long text does
// not pad every row of a large table
const MAX_COLUMN_WIDTH = 60
const MAX_COLSPAN = 100
const MAX_ROWSPAN = 1000
// More text than fits on a line of the converter
const PROSE_LENGTH = 130
/** Content that makes a table part of the page layout */
const PAGE_CONTENT =
  'table, h1, h2, h3, h4, h5, h6, article, aside, footer, header, main, nav, section'
/** Content that does so in a table without header cells */
const TEXT_CONTENT = 'ul, ol, blockquote, pre, hr'

interface Cell {
  column: number
  span: number
  lines: string[]
}

interface Row {
  isHeader: boolean
  cells: Cell[]
}

/**
 * Whether a table is used to lay out a page, such that its cells read best
 * under each other. A table with less than two columns of text is one too,
 * see `tableToText`.
 */
export function isLayoutTable(table: HTMLTableElement) {
  const role = table.getAttribute('role')
  if (role === 'presentation' || role === 'none') return true

  const cells = Array.from(table.rows).flatMap((row) => Array.from(row.cells))
  if (cells.some((cell) => cell.querySelector(PAGE_CONTENT))) return true
  // Header cells say that it is a table of data
  if (cells.some((cell) => cell.localName === 'th')) return false
  if (cells.some((cell) => cell.querySelector(TEXT_CONTENT))) return true
  return (
    !cells.some(isNumber) &&
    cells.some((cell) => textOf(cell).length > PROSE_LENGTH)
  )
}

/**
 * A table of data as text, with the columns aligned with spaces for a fixed
 * width font and separated by `|` for a proportional font. Every row has a
 * separator for every column, also for empty and spanned cells, so that a
 * value stays with its header.
 *
 * Returns undefined for a table with less than two columns of text.
 */
export function tableToText(
  table: HTMLTableElement,
  toLines: (element: Element) => string[],
) {
  const placedRows = placeCells(table, toLines)
  const columns = getColumnsWithText(placedRows)
  if (columns.size < 2) return

  const rows = placedRows
    .map((row) => keepColumns(row, columns))
    .filter((row) => row.cells.some((cell) => cell.lines.length))
  const widths = getColumnWidths(rows, columns.size)
  const render = (row: Row) => renderRow(row, widths)

  const firstBodyRow = rows.findIndex((row) => !row.isHeader)
  const headerCount = Math.max(firstBodyRow, 0)
  const underline = widths.map((width) => '-'.repeat(width)).join('-+-')

  return [
    ...(table.caption ? toLines(table.caption) : []),
    ...rows.slice(0, headerCount).flatMap(render),
    ...(headerCount ? [underline] : []),
    ...rows.slice(headerCount).flatMap(render),
  ].join('\n')
}

function textOf(element: Element) {
  return (element.textContent ?? '').trim()
}

function isNumber(cell: Element) {
  const text = textOf(cell).replace(',', '.')
  return text !== '' && !Number.isNaN(Number(text))
}

function getSpan(cell: Element, attribute: string, max: number) {
  const span = Number.parseInt(cell.getAttribute(attribute) ?? '', 10)
  return Math.min(Math.max(span || 1, 1), max)
}

function isHeaderRow(row: HTMLTableRowElement) {
  if (row.parentElement?.localName === 'thead') return true
  return Array.from(row.cells).every((cell) => cell.localName === 'th')
}

/** The column of every cell, taking colspan and rowspan into account */
function placeCells(
  table: HTMLTableElement,
  toLines: (element: Element) => string[],
): Row[] {
  // Per column the last row that a cell of a row above covers
  const coveredUntil: number[] = []

  return Array.from(table.rows, (row, rowIndex) => {
    let column = 0
    const cells = Array.from(row.cells, (cell) => {
      while ((coveredUntil[column] ?? -1) >= rowIndex) column++
      const span = getSpan(cell, 'colspan', MAX_COLSPAN)
      const lastRow = rowIndex + getSpan(cell, 'rowspan', MAX_ROWSPAN) - 1
      for (let i = 0; i < span; i++) coveredUntil[column + i] = lastRow

      const placed = { column, span, lines: toLines(cell) }
      column += span
      return placed
    })
    return { isHeader: isHeaderRow(row), cells }
  })
}

/** The columns in which a text starts, each with its new index */
function getColumnsWithText(rows: Row[]) {
  const columns = new Set<number>()
  for (const row of rows) {
    for (const cell of row.cells) {
      if (cell.lines.length) columns.add(cell.column)
    }
  }
  const sorted = Array.from(columns).sort((a, b) => a - b)
  return new Map(sorted.map((column, index) => [column, index]))
}

/** Removes the columns without text, such as those of images and spacers */
function keepColumns(row: Row, columns: Map<number, number>): Row {
  const cells = row.cells.flatMap(({ column, span, lines }) => {
    const index = columns.get(column)
    if (index === undefined) return []

    let keptSpan = 1
    for (let i = 1; i < span; i++) {
      if (columns.has(column + i)) keptSpan++
    }
    return [{ column: index, span: keptSpan, lines }]
  })
  return { isHeader: row.isHeader, cells }
}

/** A cell that spans up to the last column, so nothing follows it */
function spansToEnd(cell: Cell, columnCount: number) {
  return cell.span > 1 && cell.column + cell.span >= columnCount
}

function getColumnWidths(rows: Row[], columnCount: number) {
  const widths = new Array<number>(columnCount).fill(0)
  for (const cell of rows.flatMap((row) => row.cells)) {
    if (spansToEnd(cell, columnCount)) continue
    for (const line of cell.lines) {
      const width = Math.min(line.length, MAX_COLUMN_WIDTH)
      widths[cell.column] = Math.max(widths[cell.column], width)
    }
  }
  return widths
}

/** The lines of a row, more than one when a cell has several lines */
function renderRow(row: Row, widths: number[]) {
  const cells = new Map(row.cells.map((cell) => [cell.column, cell]))
  const last = row.cells.find((cell) => spansToEnd(cell, widths.length))
  const columnCount = last ? last.column + 1 : widths.length
  const height = row.cells.reduce(
    (max, cell) => Math.max(max, cell.lines.length),
    1,
  )

  return Array.from({ length: height }, (_, line) =>
    widths
      .slice(0, columnCount)
      .map((width, column) =>
        (cells.get(column)?.lines[line] ?? '').padEnd(width),
      )
      .join(SEPARATOR)
      .trimEnd(),
  )
}
