import { fetchActions } from '@/services/useDisplayConfig'
import { fetchTimeSeriesHeaders } from '@/services/useTimeSeries'
import { useParametersStore } from '@/stores/parameters'
import {
  ActionRequest,
  ActionResult,
  FilterActionsFilter,
  Header,
  TimeSeriesDisplaySubplot,
} from '@deltares/fews-pi-requests'
import { FilterChart, FilterSubplot, FilterSubplotItem } from './types'
import { configManager } from '@/services/application-config'
import { absoluteUrl } from '../utils/absoluteUrl'
import { uniq, uniqBy } from '../utils/uniq'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import { convertFewsPiDateTimeToJsDate } from '../date'
import { uid } from '@/lib/utils/uid'
import {
  findRunIndex,
  getLegendLineIndex,
  getLegendRunIndexes,
} from '@/lib/runs/runIndex'

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')

export async function createNewChartsForFilters(
  filters: FilterActionsFilter[],
  useDataDomain: boolean = false,
) {
  const promises = filters.map((filter) =>
    createNewChartForFilter(filter, useDataDomain),
  )
  const charts = await Promise.all(promises)
  return charts.filter((chart) => chart !== undefined)
}

async function fetchActionAndFullAction(filter: FilterActionsFilter) {
  const [action, fullAction] = await Promise.all([
    fetchActions(baseUrl, filter),
    fetchActions(baseUrl, {
      ...filter,
      fullDataPeriod: true,
    }),
  ])

  return { action, fullAction }
}

export async function createNewChartForFilter(
  filter: FilterActionsFilter,
  useDataDomain: boolean = false,
) {
  if (!filter.filterId) {
    throw new Error('Filter must have a filterId')
  }

  const promises = filter.filterId.split(',').map((id) =>
    fetchActionAndFullAction({
      ...filter,
      filterId: id,
    }),
  )
  const actions = await Promise.all(promises)
  const result = actions[0].action.results[0]

  const requests = result.requests

  let forecastLegend = result.config?.timeSeriesDisplay?.forecastLegend
  const subplot = result.config?.timeSeriesDisplay?.subplots?.[0]
  if (!subplot) return

  actions.slice(1).forEach((action) => {
    const requestsToAdd = action.action.results[0].requests
    const displayToAdd = action.action.results[0].config?.timeSeriesDisplay
    const subplotItemsToAdd = displayToAdd?.subplots?.[0].items ?? []
    forecastLegend = addForecastLegend(
      { forecastLegend },
      {
        forecastLegend: displayToAdd?.forecastLegend,
        subplot: { items: subplotItemsToAdd },
      },
    )
    requests.push(...requestsToAdd)
    subplot.items.push(...subplotItemsToAdd)
  })

  const filterId = filter.filterId
  if (!filterId) return

  const headers = await fetchTimeSeriesHeaders(baseUrl, requests)
  const filterSubplot = subplotToFilterSubplot(
    filterId,
    subplot,
    headers,
    requests,
  )

  const newChart: FilterChart = {
    id: uid(),
    type: 'filter',
    title: getFilterSubplotTitle(filterSubplot),
    subplot: filterSubplot,
    requests,
    forecastLegend,
    fullDomain: getDomainFromResult(actions[0].fullAction.results[0]),
  }
  if (useDataDomain) {
    newChart.domain = getDomainFromResult(result)
  }
  return newChart
}

function getDomainFromResult(result: ActionResult) {
  const period = result.config?.timeSeriesDisplay?.period
  if (!period) return

  const periodStart = convertFewsPiDateTimeToJsDate(period.startDate, 'Z')
  const periodEnd = convertFewsPiDateTimeToJsDate(period.endDate, 'Z')
  return [periodStart, periodEnd] as [Date, Date]
}

function subplotToFilterSubplot(
  filterId: string,
  item: TimeSeriesDisplaySubplot,
  headers: Record<string, Header[]>,
  requests: ActionRequest[],
): FilterSubplot {
  const parametersStore = useParametersStore()

  const newItems = item.items.flatMap((item) => {
    const header = headers[item.request ?? '']?.[0]
    const request = requests.find((req) => req.key === item.request)

    if (!request) return []
    if (!header) return []

    const requestUrl = absoluteUrl(`${baseUrl}/${request}`)

    const methodKey: keyof FilterSubplotItem['filter'] = 'resamplingMethods'
    const resamplingMethods = requestUrl.searchParams.get(methodKey)

    const timeStepIdKey: keyof FilterSubplotItem['filter'] =
      'resamplingTimeStepIds'
    const resamplingTimeStepIds = requestUrl.searchParams.get(timeStepIdKey)

    const omitMissingKey: keyof FilterSubplotItem['filter'] =
      'resamplingOmitMissing'
    const resamplingOmitMissing =
      requestUrl.searchParams.get(omitMissingKey) === 'true'

    const filter: FilterSubplotItem['filter'] = {
      filterId,
      locationIds: header.locationId,
      parameterIds: header.parameterId,
      moduleInstanceIds: header.moduleInstanceId,
    }

    if (resamplingMethods) {
      filter.resamplingMethods = resamplingMethods
    }

    if (resamplingTimeStepIds) {
      filter.resamplingTimeStepIds = resamplingTimeStepIds
    }

    if (resamplingOmitMissing) {
      filter.resamplingOmitMissing = resamplingOmitMissing
    }

    const parameter = parametersStore.byId(header.parameterId)
    const parameterGroup = parameter?.parameterGroup
    const locationName = header.stationName ?? header.locationId

    const filterItem: FilterSubplotItem = {
      ...item,
      filter,
      locationName,
      parameterGroup,
      id: uid(),
    }
    return filterItem
  })

  replaceDuplicateColors(newItems)
  replaceDuplicateLegendNames(newItems)
  return { ...item, items: newItems }
}

export function getFilterSubplotTitle(subplot: {
  items: Pick<FilterSubplotItem, 'parameterGroup' | 'locationName'>[]
}) {
  const uniqueParameterGroups = getParameterGroups(subplot.items)
  const uniqueLocationNames = getLocationNames(subplot.items)

  const format = (items: string[]) => {
    const displayed = items.slice(0, 2).join(', ')
    const extra = items.length > 2 ? `, +${items.length - 2} more` : ''
    return displayed + extra
  }

  return `${format(uniqueParameterGroups)} at ${format(uniqueLocationNames)}`
}

export function canAddFilterToChart(
  chart: FilterChart,
  filter: FilterActionsFilter,
): boolean {
  const addPosition = getAddPositionForFilter(chart, filter)
  return addPosition !== undefined
}

function getAddPositionForFilter(
  chart: FilterChart,
  filter: FilterActionsFilter,
) {
  const parametersStore = useParametersStore()

  const filterParameter = Array.isArray(filter.parameterIds)
    ? filter.parameterIds[0]
    : filter.parameterIds?.split(',')[0]
  const filterParameterGroup =
    parametersStore.byId(filterParameter)?.parameterGroup
  if (!filterParameterGroup) {
    throw new Error('No parameter group found for filter')
  }

  const items = chart.subplot.items
  const leftItem = items.find((item) => item.yAxis?.axisPosition === 'left')
  const rightItem = items.find((item) => item.yAxis?.axisPosition === 'right')
  const leftParameterGroup = leftItem?.parameterGroup
  const rightParameterGroup = rightItem?.parameterGroup

  if (
    filterParameterGroup === leftParameterGroup ||
    leftParameterGroup === undefined
  ) {
    return 'left'
  }
  if (
    filterParameterGroup === rightParameterGroup ||
    rightParameterGroup === undefined
  ) {
    return 'right'
  }
}

export async function addFilterToChart(
  chart: FilterChart,
  filter: FilterActionsFilter,
) {
  const position = getAddPositionForFilter(chart, filter)
  if (!position) return

  await addFilterToChartPosition(chart, filter, position)
}

async function addFilterToChartPosition(
  chart: FilterChart,
  filter: FilterActionsFilter,
  position: 'left' | 'right',
) {
  const newChart = await createNewChartForFilter(filter)

  if (!newChart) return

  newChart.subplot.items.forEach((item) => {
    if (!item.yAxis) return
    item.yAxis.axisPosition = position
  })

  chart.forecastLegend = addForecastLegend(chart, newChart)

  const newItems = [...chart.subplot.items, ...newChart.subplot.items]
  const uniqItems = uniqBy(newItems, (item) => item.request)
  replaceDuplicateColors(uniqItems)
  replaceDuplicateLegendNames(newItems)

  chart.subplot.items = uniqItems

  const newRequests = [...chart.requests, ...newChart.requests]
  chart.requests = uniqBy(newRequests, (req) => req.request)

  chart.title = getFilterSubplotTitle(chart.subplot)

  if (chart.fullDomain && newChart.fullDomain) {
    const fullDomainTimes = [
      ...(chart.fullDomain ?? []),
      ...(newChart.fullDomain ?? []),
    ].map((date) => date.getTime())

    chart.fullDomain = [
      new Date(Math.min(...fullDomainTimes)),
      new Date(Math.max(...fullDomainTimes)),
    ]
  } else {
    chart.fullDomain = chart.fullDomain ?? newChart.fullDomain
  }
}

/**
 * The forecast legend with the runs of an added chart. Each answer of FEWS
 * numbers its own runs, so a number that is of another run already becomes the
 * next one that is free, also in the names of the added series.
 */
export function addForecastLegend(
  { forecastLegend }: Pick<FilterChart, 'forecastLegend'>,
  added: {
    forecastLegend?: string
    subplot: { items: Pick<FilterSubplotItem, 'legend'>[] }
  },
): string | undefined {
  if (!added.forecastLegend) return forecastLegend
  const { lines, newNumbers } = mergeLegendLines(
    forecastLegend,
    added.forecastLegend,
  )
  const addedIndexes = getLegendRunIndexes(added.forecastLegend)
  for (const item of added.subplot.items) {
    if (!item.legend) continue
    const index = findRunIndex(item.legend, addedIndexes)
    const number = index === undefined ? undefined : newNumbers.get(index)
    if (number === undefined || number === index) continue
    item.legend = replaceLast(item.legend, `[${index}]`, `[${number}]`)
  }
  return lines.join('\n')
}

/** The lines of both, and the new number of each run that is added */
function mergeLegendLines(legend: string | undefined, added: string) {
  const lines = legend?.split('\n') ?? []
  const taken = getLegendRunIndexes(legend)
  const withoutNumber = (line: string) =>
    replaceLast(line, `[${getLegendLineIndex(line)}]`, '')

  const newNumbers = new Map<number, number>()
  for (const line of added.split('\n')) {
    const index = getLegendLineIndex(line)
    if (index === undefined) {
      if (!lines.includes(line)) lines.push(line)
      continue
    }
    const same = lines.find(
      (other) => withoutNumber(other) === withoutNumber(line),
    )
    let number = same === undefined ? index : getLegendLineIndex(same)!
    if (same === undefined) {
      while (taken.has(number)) number++
      taken.add(number)
      lines.push(replaceLast(line, `[${index}]`, `[${number}]`))
    }
    newNumbers.set(index, number)
  }
  return { lines, newNumbers }
}

function replaceLast(text: string, search: string, replacement: string) {
  const place = text.lastIndexOf(search)
  if (place < 0) return text
  return text.slice(0, place) + replacement + text.slice(place + search.length)
}

function addLocationNameToLegend(item: FilterSubplotItem) {
  if (!item.legend || !item.locationName) return
  if (item.legend.includes(item.locationName)) return

  // Place location name before [d+] if it exists
  // otherwise appends it at the end.
  item.legend = item.legend.replace(/(\[\d+\])?$/, ` ${item.locationName} $1`)
}

export function replaceDuplicateLegendNames(items: FilterSubplotItem[]) {
  const seenLegends = new Map<string, FilterSubplotItem>()

  items.forEach((item) => {
    if (!item.legend) return

    const seenItem = seenLegends.get(item.legend)
    if (seenItem) {
      addLocationNameToLegend(item)
      addLocationNameToLegend(seenItem)
    } else {
      seenLegends.set(item.legend, item)
    }
  })
}

export function replaceDuplicateColors(items: FilterSubplotItem[]) {
  const { colors } = useTaskRunColorsStore()

  const seenColors = new Set<string>()
  const availableColors = [...colors].toReversed()

  function findValidColor() {
    while (availableColors.length > 0) {
      const color = availableColors.pop()
      if (color && !seenColors.has(color)) {
        return color
      }
    }
  }

  items.forEach((item) => {
    if (!item.color) return

    if (seenColors.has(item.color)) {
      const newColor = findValidColor()
      item.color = newColor ?? item.color
    }

    seenColors.add(item.color)
  })
}

export function getLocationNames(
  items: Pick<FilterSubplotItem, 'locationName'>[],
) {
  return uniq(items.map((item) => item.locationName ?? ''))
}

export function getLocationIds(items: FilterSubplotItem[]) {
  return uniq(items.flatMap((item) => item.filter.locationIds ?? []))
}

export function getParameterIds(items: FilterSubplotItem[]) {
  return uniq(items.flatMap((item) => item.filter.parameterIds ?? []))
}

export function getParameterGroups(
  items: Pick<FilterSubplotItem, 'parameterGroup'>[],
) {
  return uniq(items.flatMap((item) => item.parameterGroup ?? []))
}

export function getModuleInstanceIds(items: FilterSubplotItem[]) {
  return uniq(items.flatMap((item) => item.filter.moduleInstanceIds ?? []))
}

export function getFilterIds(items: FilterSubplotItem[]) {
  return uniq(items.flatMap((item) => item.filter.filterId ?? []))
}
