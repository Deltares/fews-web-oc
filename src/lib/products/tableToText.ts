// How a row reads. The columns are not padded to equal width: mail and the log
// panel use a proportional font, and padding makes a mailto link longer.
const SEPARATOR = ' | '
const HEADER_LINE = '---'
/**
 * A table with these is part of the page layout, not a table of data. Headings
 * in the caption or a header cell say nothing: they name the data.
 */
const PAGE_CONTENT = ':scope table, :scope td :is(h1, h2, h3, h4, h5, h6)'

/**
 * The lines of a cell per row and column: empty where a rowspan covers the
 * column, and null where a colspan does.
 */
type Grid = (string[] | null)[][]

/**
 * A table of data as text, with the cells of a row separated by `|`, so that a
 * value stays with its header. Returns undefined for a table that lays out a
 * page, of which the cells read best under each other.
 */
export function tableToText(
  table: HTMLTableElement,
  toText: (element: Element) => string,
) {
  const role = table.getAttribute('role')
  if (role === 'presentation' || role === 'none') return
  if (table.querySelector(PAGE_CONTENT)) return

  const { grid, columns } = readCells(table, toText)
  if (columns.length < 2) return

  // The head: the first rows that are in a <thead> or only have header cells
  const firstBodyRow = Array.from(table.rows).findIndex(
    (row) =>
      row.parentElement?.localName !== 'thead' &&
      row.querySelector(':scope > td'),
  )
  const rows = grid.map((cells) => toLines(cells, columns))
  const head = rows.slice(0, Math.max(0, firstBodyRow)).flat()
  const body = rows.slice(Math.max(0, firstBodyRow)).flat()
  if (head.length && body.length) head.push(HEADER_LINE)

  const captions = Array.from(table.querySelectorAll('caption'), toText)
  return [...captions, ...head, ...body].filter(Boolean).join('\n')
}

/** The cells in a grid, and the columns in which a text starts */
function readCells(
  table: HTMLTableElement,
  toText: (element: Element) => string,
) {
  const rows = Array.from(table.rows)
  const grid: Grid = rows.map(() => [])
  const columns = new Set<number>()

  for (const [y, row] of rows.entries()) {
    // A cell does not span beyond its thead, tbody or tfoot
    const section = row.parentElement as HTMLTableSectionElement
    const rowsLeft = section.rows.length - row.sectionRowIndex
    let x = 0
    for (const cell of row.cells) {
      while (grid[y][x] !== undefined) x++
      const lines = toText(cell)
        .split('\n')
        .filter((line) => line.trim())
      if (lines.length) columns.add(x)

      // A rowspan of 0 covers all rows that are left
      const height = Math.min(cell.rowSpan || rowsLeft, rowsLeft)
      cover(grid.slice(y, y + height), x, cell.colSpan)
      grid[y][x] = lines
      x += cell.colSpan
    }
  }
  return { grid, columns: [...columns].toSorted((a, b) => a - b) }
}

/** Marks the places that a cell covers, in the rows from its own one */
function cover(rows: Grid, x: number, colSpan: number) {
  for (const cells of rows) {
    cells[x] = []
    for (let i = 1; i < colSpan; i++) cells[x + i] = null
  }
}

/** The lines of a row, more than one when a cell has several lines */
function toLines(cells: Grid[number], columns: number[]) {
  // Nothing follows a cell that spans to the end of the row
  const last = cells.findLastIndex((cell) => cell !== null)
  const shown = columns.filter((column) => column <= last)
  const height = Math.max(0, ...shown.map((x) => cells[x]?.length ?? 0))

  return Array.from({ length: height }, (_, line) =>
    shown
      .map((x) => cells[x]?.[line] ?? '')
      .join(SEPARATOR)
      .trimEnd(),
  )
}
