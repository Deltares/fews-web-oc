import type {
  Header,
  TimeSeriesDisplaySubplotItem,
} from '@deltares/fews-pi-requests'
import type { ChartConfig } from './types/ChartConfig'
import type { ThresholdLine } from './types/ThresholdLine'

const MAX_MILLISECONDS_FROM_EPOCH = 8.64e15

type HeaderThreshold = NonNullable<Header['thresholds']>[number]

export function isUniqueThreshold(
  threshold: ThresholdLine,
  index: number,
  thresholds: ThresholdLine[],
): boolean {
  return (
    thresholds.findIndex(
      (t) =>
        t.value === threshold.value &&
        t.description === threshold.description &&
        t.yAxisIndex === threshold.yAxisIndex &&
        t.groupId === threshold.groupId,
    ) === index
  )
}

export function getThresholdLinesFromItem(
  item: TimeSeriesDisplaySubplotItem,
  config: ChartConfig,
): ThresholdLine[] {
  if (item.type === 'horizontalColorCode' || item.thresholdAxis === 'none') {
    return []
  }
  if (item.thresholds === undefined) return []

  const yAxes = config.yAxis ?? []
  const axisPosition = item.yAxis?.axisPosition ?? 'left'
  const positions =
    item.thresholdAxis === 'both'
      ? (['left', 'right'] as const)
      : ([item.thresholdAxis ?? axisPosition] as const)
  const axisIndices = positions.flatMap((position) => {
    const index = yAxes.findIndex(
      (axis, axisIndex) =>
        (axis.position ?? (axisIndex === 0 ? 'left' : 'right')) === position,
    )
    if (index >= 0) return [index]
    return yAxes.length === 0 && position === 'left' ? [0] : []
  })

  return item.thresholds.flatMap((threshold) => {
    const value = threshold.value
    if (value === undefined) return []
    return axisIndices.map((yAxisIndex) => ({
      id: `threshold:${yAxisIndex}:${value}:${encodeURIComponent(threshold.label ?? '')}`,
      x1: new Date(-MAX_MILLISECONDS_FROM_EPOCH),
      x2: new Date(MAX_MILLISECONDS_FROM_EPOCH),
      value,
      description: threshold.label ?? '',
      labelPosition: threshold.labelAlignment,
      yAxisIndex,
      color: threshold.color ?? item.color ?? 'currentColor',
      groupId: 'Thresholds',
      groupName: 'Thresholds',
    }))
  })
}

export function joinThresholdHeader(
  threshold: ThresholdLine,
  headers: HeaderThreshold[],
): ThresholdLine {
  const matchingValues = headers.filter(
    (header) => Number(header.value) === threshold.value,
  )
  const header =
    matchingValues.find(
      (candidate) =>
        (candidate.label ?? '') === threshold.description ||
        (candidate.name ?? '') === threshold.description,
    ) ?? (matchingValues.length === 1 ? matchingValues[0] : undefined)
  if (!header) return threshold

  return {
    ...threshold,
    id: header.id ?? threshold.id,
    groupId: header.groupId ?? 'Thresholds',
    groupName: header.groupName ?? header.groupId ?? 'Thresholds',
  }
}

export function getThresholdLegendGroup(threshold: ThresholdLine): string {
  if (!threshold.groupId || threshold.groupId === 'Thresholds') {
    return 'Thresholds'
  }
  const groupName = threshold.groupName ?? threshold.groupId
  return `threshold:${encodeURIComponent(threshold.groupId)}:${encodeURIComponent(groupName)}`
}

export function getThresholdLegendGroupLabel(group: string): string {
  if (!group.startsWith('threshold:')) return group
  const [, , encodedName] = group.split(':')
  return encodedName ? decodeURIComponent(encodedName) : group
}

export function getThresholdValues(
  thresholds: ThresholdLine[],
  thresholdAxisScaling: TimeSeriesDisplaySubplotItem['thresholdAxisScaling'],
): number[] {
  const values = thresholds.map((t) => t.value) ?? []
  switch (thresholdAxisScaling) {
    case 'two thresholds':
      return values.slice(0, 2)
    case 'no thresholds':
      return []
    case 'all thresholds':
    default:
      return values
  }
}
