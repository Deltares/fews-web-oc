import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import type {
  ActionPeriod,
  ActionRequest,
  ActionResult,
  ActionsResponse,
  TimeSeriesDisplaySubplot,
  TimeSeriesGridActionsFilter,
} from '@deltares/fews-pi-requests'
import type { DisplayConfig } from './DisplayConfig'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import {
  convertJsDateToFewsPiDateTime,
  convertJSDateToFewsPiParameter,
} from '@/lib/date'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import { uid } from '@/lib/utils/uid'
import { ChartConfig } from '@/lib/charts/types/ChartConfig'
import { convertActionPeriodToDomain } from '@/lib/period'

/**
 * The chart with the colors of the picked runs, and beside those the colors of
 * the series itself. The answer of FEWS is not changed, as it is used again when
 * the colors change.
 */
function toChartConfig(subPlot: TimeSeriesDisplaySubplot): ChartConfig {
  const taskRunColorsStore = useTaskRunColorsStore()
  const chart = timeSeriesDisplayToChartConfig(subPlot)
  const items = subPlot.items.map((item) => {
    const color = item.taskRunId && taskRunColorsStore.getColor(item.taskRunId)
    return color ? { ...item, color } : item
  })
  if (items.every(({ color }, index) => color === subPlot.items[index].color))
    return chart
  const colored = timeSeriesDisplayToChartConfig({ ...subPlot, items })
  for (const [index, item] of colored.series.entries()) {
    const { style, markerStyle } = chart.series[index]
    item.ownStyle = { style, markerStyle }
  }
  return colored
}

/**
 * Converts the actions response to an array of display configurations.
 * @param actionsResponse The actions response object.
 * @returns An array of display configurations.
 */
type DisplayConfigKey = 'timeSeriesDisplay' | 'scalar1DDisplay'

type TimeSeriesDisplayConfig = {
  title?: string
  index?: number
  plotId?: string
  forecastLegend?: string
  subplots?: TimeSeriesDisplaySubplot[]
  period?: ActionPeriod
}

function getDisplayConfigFromResult(
  result: ActionResult,
  displayKey: DisplayConfigKey,
  nodeId: string | undefined,
  uniquePlotIds: Set<string>,
): DisplayConfig | undefined {
  const resultConfig = result.config as
    | {
        timeSeriesDisplay?: TimeSeriesDisplayConfig
        scalar1DDisplay?: TimeSeriesDisplayConfig
      }
    | undefined

  const displayConfig = resultConfig?.[displayKey]
  if (!displayConfig) return

  const title = displayConfig.title ?? ''
  const displayIndex = displayConfig.index
  // TODO: Remove this when the backend is fixed to always return an unique plotId.
  let plotId = displayConfig.plotId ?? uid()
  if (uniquePlotIds.has(plotId)) {
    console.warn(
      `Duplicate plotId found: ${plotId}. Adding index to make it unique.`,
    )
    plotId = `${plotId}-${displayIndex}`
  }
  uniquePlotIds.add(plotId)

  const subplots = displayConfig.subplots?.map(toChartConfig) ?? []
  const period = displayConfig.period
  const display: DisplayConfig = {
    id: title,
    title,
    forecastLegend: displayConfig.forecastLegend,
    plotId,
    nodeId: nodeId,
    class: 'singles',
    index: displayIndex,
    requests: addPeriodIfNotSet(result.requests, period),
    period,
    subplots,
  }
  return display
}

export function actionsResponseToDisplayConfig(
  actionsResponse: ActionsResponse,
  nodeId: string | undefined,
): DisplayConfig[] {
  return actionsResponseToDisplayConfigByKey(
    actionsResponse,
    nodeId,
    'timeSeriesDisplay',
  )
}

export function actionsResponseToScalar1DDisplayConfig(
  actionsResponse: ActionsResponse,
  nodeId: string | undefined,
): DisplayConfig[] {
  return actionsResponseToDisplayConfigByKey(
    actionsResponse,
    nodeId,
    'scalar1DDisplay',
  )
}

function actionsResponseToDisplayConfigByKey(
  actionsResponse: ActionsResponse,
  nodeId: string | undefined,
  displayKey: DisplayConfigKey,
): DisplayConfig[] {
  const displays: DisplayConfig[] = []
  const uniquePlotIds = new Set<string>()
  for (const result of actionsResponse.results) {
    if (result.config === undefined) continue
    const display = getDisplayConfigFromResult(
      result,
      displayKey,
      nodeId,
      uniquePlotIds,
    )
    if (!display) continue
    if (actionsResponse.taskRunIds?.length) {
      display.taskRunIds = actionsResponse.taskRunIds
    }
    displays.push(display)
  }
  return displays
}

function addPeriodIfNotSet(
  requests: ActionRequest[],
  period: ActionPeriod | undefined,
): ActionRequest[] {
  const domain = period ? convertActionPeriodToDomain(period) : undefined
  return requests.map((request) => {
    const url = request.request
    if (
      domain === undefined ||
      url.includes('startTime') ||
      url.includes('endTime')
    ) {
      return request
    }

    const startTime = convertJSDateToFewsPiParameter(domain[0])
    const endTime = convertJSDateToFewsPiParameter(domain[1])
    return {
      ...request,
      request: `${url}&startTime=${startTime}&endTime=${endTime}`,
    }
  })
}

export function addIndexToKeys(results: ActionResult[]) {
  results.forEach((result) => {
    result.requests.forEach((request) => {
      request.key = bytesToHex(sha256(utf8ToBytes(request.request)))
    })
    if (result.config?.timeSeriesDisplay?.subplots) {
      let i = 0
      result.config.timeSeriesDisplay.subplots.forEach((subPlot) => {
        subPlot.items.forEach((item) => {
          if (item.request === undefined) {
            item.request = `${result.requests[0].key}[${i}]`
          }
          i++
        })
      })
    }
  })
}

export function addFilterPeriodToConfig(
  results: ActionResult[],
  filter: TimeSeriesGridActionsFilter,
) {
  if (!filter.startTime || !filter.endTime) return

  const startTime = new Date(filter.startTime)
  const endTime = new Date(filter.endTime)
  if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
    return
  }

  const startDate = convertJsDateToFewsPiDateTime(startTime)
  const endDate = convertJsDateToFewsPiDateTime(endTime)

  results.forEach((result) => {
    if (!result.config) return

    for (const config of [
      result.config.timeSeriesDisplay,
      result.config.scalar1DDisplay,
    ]) {
      if (!config || config.period) continue
      config.period = { startDate, endDate }
    }
  })
}

export function replaceDuplicateColors(
  response: ActionsResponse,
  colors: string[],
) {
  const seenColors = new Set<string>()
  const availableColors = [...colors].toReversed()

  const results = response.results
  const subplots = results.flatMap(
    (result) => result.config?.timeSeriesDisplay?.subplots ?? [],
  )
  const subplotItems = subplots.flatMap((subplot) => subplot.items)

  function findValidColor() {
    while (availableColors.length > 0) {
      const color = availableColors.pop()
      if (color && !seenColors.has(color)) {
        return color
      }
    }
  }

  subplotItems.forEach((item) => {
    if (!item.color) return

    if (seenColors.has(item.color)) {
      const newColor = findValidColor()
      item.color = newColor ?? item.color
    }

    seenColors.add(item.color)
  })
}

export function getDomainWithConfigFallback(
  startTime: Date | undefined,
  endTime: Date | undefined,
  config: DisplayConfig,
): [Date, Date] | undefined {
  const period = convertActionPeriodToDomain(config.period)

  const _startTime = startTime ?? period?.[0]
  const _endTime = endTime ?? period?.[1]
  if (!_startTime || !_endTime) return

  return [_startTime, _endTime]
}

export function getSubplotWithDomain(
  subplot: ChartConfig,
  domain: [Date, Date] | undefined,
) {
  if (!domain) return subplot

  const axis = subplot.xAxis?.[0]
  const updatedAxis = { ...axis, kind: axis?.kind ?? 'time', domain }

  return {
    ...subplot,
    xAxis: updatedAxis ? [updatedAxis] : subplot.xAxis,
  }
}
