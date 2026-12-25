import { shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { getColumnFormat, type ColumnFormat } from '@/lib/table/columnFormat'
import type { TableData } from '@/lib/table/tableData'
import { isOtherTable } from '@/lib/table/tablePosition'

/**
 * How the values of each series are shown: the decimals and the room of its
 * column. A format only grows while the table stays the same table, so the
 * columns do not jump when rows are loaded or refreshed, or when more series
 * arrive; another table, see {@link isOtherTable}, starts again.
 */
export function useColumnFormats(
  rows: MaybeRefOrGetter<readonly TableData[]>,
  seriesIds: MaybeRefOrGetter<readonly string[]>,
) {
  const formats = shallowRef<ReadonlyMap<string, ColumnFormat>>(new Map())
  let formattedIds: readonly string[] = []

  watch(
    [() => toValue(rows), () => toValue(seriesIds)],
    ([currentRows, ids]) => {
      // More or fewer series of the same table keep what the others have
      const previous = isOtherTable(formattedIds, ids)
        ? undefined
        : formats.value
      formattedIds = ids
      formats.value = new Map(
        ids.map((id) => [
          id,
          getColumnFormat(currentRows, id, previous?.get(id)),
        ]),
      )
    },
    { immediate: true },
  )

  return formats
}

/**
 * The room of the marks before the numbers of a column, in px. From left to
 * right: the line of a run (3), the shape of its flag (11) with a little
 * room on both sides, the pencil of a saved change, the number.
 */
const flagRoom = 17
const editRoom = 16
/**
 * The room a column with flags has before its line, so the line is clearly
 * nearer to its own numbers than to those of the column on its left. More
 * with pencils, which stand between the line and the number.
 */
const flagLead = 12

function getMarkRoom(format: ColumnFormat) {
  return (
    (format.hasFlagMark ? flagRoom : 0) + (format.hasEditMark ? editRoom : 0)
  )
}

/**
 * The room for the longest value of a column with the marks before it: the
 * line and the shape of a flag stand at its left, at one place for all rows.
 */
export function getValuesWidth(format: ColumnFormat | undefined): string {
  if (!format) return '1ch'
  return `calc(${format.valueLength}ch + ${getMarkRoom(format)}px)`
}

/** The room in a cell for the values of a column, see {@link getValuesWidth} */
export function getColumnWidth(format: ColumnFormat | undefined): string {
  if (!format) return '1ch'
  const lead = format.hasFlagMark
    ? flagLead + (format.hasEditMark ? editRoom : 0)
    : 0
  return `calc(${format.valueLength}ch + ${getMarkRoom(format) + lead}px)`
}
