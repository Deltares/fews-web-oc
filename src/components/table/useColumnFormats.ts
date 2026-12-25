import { shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { getColumnFormat, type ColumnFormat } from '@/lib/table/columnFormat'
import type { TableData } from '@/lib/table/tableData'

/**
 * How the values of each series are shown: the decimals and the room of its
 * column. A format only grows while the table shows the same series, so the
 * columns do not jump when rows are loaded or refreshed; other series start
 * again.
 */
export function useColumnFormats(
  rows: MaybeRefOrGetter<readonly TableData[]>,
  seriesIds: MaybeRefOrGetter<readonly string[]>,
) {
  const formats = shallowRef<ReadonlyMap<string, ColumnFormat>>(new Map())
  let formattedSeries = ''

  watch(
    [() => toValue(rows), () => toValue(seriesIds)],
    ([currentRows, ids]) => {
      const series = JSON.stringify(ids)
      const previous = series === formattedSeries ? formats.value : undefined
      formattedSeries = series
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

/** The room in a cell for the longest value of a column and its marks */
export function getColumnWidth(format: ColumnFormat | undefined): string {
  if (!format) return '1ch'
  // A mark is a shape of 11px or an icon, with its margins
  return `calc(${format.valueLength}ch + ${format.markCount * 20}px)`
}
