import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getSeriesName } from '@/lib/series/seriesHeaderName'
import { groupSeriesNames } from '@/lib/series/seriesNameGroups'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { TableHeaders } from './types/TableHeaders'

/**
 * The headers of the table: the date and one per series. Series next to
 * each other that share the start of their name and their unit get a group
 * header with that part, and keep only what tells them apart; see
 * {@link groupSeriesNames}.
 */
export function createTableHeaders(
  chartSeriesArray: ChartSeries[] | undefined,
  seriesIds: string[],
  allowDateSorting: boolean,
  resources?: Readonly<Record<string, Series>>,
): TableHeaders[] {
  if (chartSeriesArray === undefined) return []
  const tableHeaders: TableHeaders[] = []
  tableHeaders.push({
    key: 'date',
    title: 'Date',
    editable: false,
    sortable: allowDateSorting,
  })

  const series = seriesIds.flatMap((seriesId) => {
    const chartSeries = chartSeriesArray.find((s) => s.id === seriesId)
    return chartSeries ? [chartSeries] : []
  })
  const { groups, names } = groupSeriesNames(
    series.map((chartSeries) => ({
      // A series without a legend text is called after its values, as in
      // the chart; without that too it is still a column to tell apart
      name: getSeriesName(chartSeries, resources) || chartSeries.id,
      unit: chartSeries.unit,
    })),
  )

  series.forEach((chartSeries, index) => {
    const name = names[index]
    const group = groups[name.group]
    const previous = index > 0 ? groups[names[index - 1].group] : undefined
    tableHeaders.push({
      key: chartSeries.id,
      title: name.shortName,
      fullName: name.fullName,
      group:
        group.label === undefined
          ? undefined
          : {
              id: `group-${name.group}`,
              label: group.label,
              title: group.title ?? group.label,
            },
      // A line before the column: where a group starts or has ended
      startsGroup:
        previous !== undefined &&
        previous !== group &&
        (group.label !== undefined || previous.label !== undefined),
      color: chartSeries.style.stroke?.toString(),
      editable: chartSeries.editable ?? false,
    })
  })
  return tableHeaders
}
