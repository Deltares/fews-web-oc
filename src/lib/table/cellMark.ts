import type { TableSeriesData } from './tableData'

/** The shape of the flag mark in a table cell; the colour comes with it */
export type CellMarkShape = 'triangle' | 'diamond' | 'circle'

type CellDatum = Partial<
  Pick<
    TableSeriesData,
    'y' | 'flagQuality' | 'flagEdit' | 'flagOrigin' | 'comment' | 'user'
  >
>

/** Whether the cell has a number to show; a missing value is `null` */
export function hasCellValue(datum: Pick<CellDatum, 'y'>): boolean {
  return typeof datum.y === 'number' && !Number.isNaN(datum.y)
}

/**
 * Whether somebody changed the value: the event names a user. The origin of
 * the flag does not tell: FEWS itself gives a time without a value a flag
 * that is "completed" or "corrected", without anybody having edited it.
 */
export function isEditedCell(datum: Pick<CellDatum, 'user'>): boolean {
  return Boolean(datum.user?.trim())
}

function getQualityShape(datum: CellDatum): CellMarkShape | undefined {
  if (datum.flagQuality === 'DOUBTFUL') return 'triangle'
  if (datum.flagQuality === 'UNRELIABLE') return 'diamond'
  // Reliable has no mark; an accumulation reset is reliable and keeps its dot
  return datum.flagEdit === 'Accumulation Reset' ? 'circle' : undefined
}

/**
 * The flag mark of a cell, so the quality does not depend on colour alone:
 * doubtful is a triangle, unreliable a diamond, reliable has no mark.
 *
 * A cell without a value never has one: FEWS gives times that have no value
 * a flag such as "completed unreliable", which says nothing about a value.
 * The flag stays in the tooltip of the cell. Such a cell has a pencil when
 * a user emptied it and a comment icon when it has a comment, see
 * {@link isEditedCell}.
 */
export function getCellMarkShape(datum: CellDatum): CellMarkShape | undefined {
  return hasCellValue(datum) ? getQualityShape(datum) : undefined
}
