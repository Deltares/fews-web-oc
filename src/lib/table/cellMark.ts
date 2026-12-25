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
 * Whether somebody changed the value: its flag is not of the original data,
 * or the event names a user.
 */
export function isEditedCell(
  datum: Pick<CellDatum, 'flagOrigin' | 'user'>,
): boolean {
  return (
    datum.flagOrigin === 'CORRECTED' ||
    datum.flagOrigin === 'COMPLETED' ||
    Boolean(datum.user)
  )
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
 * A cell without a value has no mark: FEWS gives times that have no value yet
 * the flag "unreliable", which says nothing about a value. It keeps its mark
 * when somebody edited it or wrote a comment.
 */
export function getCellMarkShape(datum: CellDatum): CellMarkShape | undefined {
  if (!hasCellValue(datum) && !isEditedCell(datum) && !datum.comment) {
    return undefined
  }
  return getQualityShape(datum)
}
