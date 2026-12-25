import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { findSeriesUnit, getSeriesName } from '@/lib/series/seriesHeaderName'
import { groupSeriesNames } from '@/lib/series/seriesNameGroups'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { TableHeaders } from './types/TableHeaders'

/**
 * The headers of the table: the date and one per series. Series next to
 * each other that share the start of their name and their unit get a group
 * header with that part, and keep only what tells them apart; see
 * {@link groupSeriesNames}.
 *
 * The unit of a series is often only known when its time series is loaded.
 * While the table is loading, a series without a known unit stays in the
 * group its name gives it when the others of that group agree on a unit, so
 * the headers do not split and join again for every answer that arrives.
 */
export function createTableHeaders(
  chartSeriesArray: ChartSeries[] | undefined,
  seriesIds: string[],
  allowDateSorting: boolean,
  resources?: Readonly<Record<string, Series>>,
  isLoading = false,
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
    getNamesWithUnits(series, resources, isLoading),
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

function getNamesWithUnits(
  series: ChartSeries[],
  resources: Readonly<Record<string, Series>> | undefined,
  isLoading: boolean,
) {
  const items = series.map((chartSeries) => ({
    // A series without a legend text is called after its values, as in
    // the chart; without that too it is still a column to tell apart
    name: getSeriesName(chartSeries, resources) || chartSeries.id,
    unit: findSeriesUnit(chartSeries, resources),
  }))
  const isUnknown = items.some((item) => item.unit === undefined)
  if (!isLoading || !isUnknown) {
    return items.map((item) => ({ name: item.name, unit: item.unit ?? '' }))
  }

  // The groups the names alone give, and the units known in each of them
  const { names } = groupSeriesNames(
    items.map((item) => ({ name: item.name, unit: '' })),
  )
  const knownUnits = new Map<number, Set<string>>()
  items.forEach((item, index) => {
    if (item.unit === undefined) return
    const group = names[index].group
    knownUnits.set(group, (knownUnits.get(group) ?? new Set()).add(item.unit))
  })
  return items.map((item, index) => {
    const known = knownUnits.get(names[index].group)
    const shared = known?.size === 1 ? [...known][0] : ''
    return { name: item.name, unit: item.unit ?? shared }
  })
}
