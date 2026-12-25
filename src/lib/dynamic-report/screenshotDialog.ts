import type { TopologyNode } from '@deltares/fews-pi-requests'
import type { Layer } from '@deltares/fews-wms-requests'
import { formatDisplayDate } from '@/lib/date/formatDisplayDate'
import { nodeHasMap } from '@/lib/topology/nodes'

export interface MapNodeEntry {
  node: TopologyNode
  parent?: TopologyNode
}

export interface ScreenshotElevation {
  value: number
  unit?: string
  kind: 'depth' | 'elevation'
}

export interface ScreenshotContext {
  source: string
  layerTitle?: string
  groupTitle?: string
  moduleInstanceId?: string
  elevation?: ScreenshotElevation
  validTime: string
}

export type TranslateFn = (
  key: string,
  params?: Record<string, unknown>,
) => string

export function collectMapNodes(roots: TopologyNode[]): MapNodeEntry[] {
  const result: MapNodeEntry[] = []
  function collect(items: TopologyNode[], parent?: TopologyNode) {
    for (const node of items) {
      if (nodeHasMap(node)) result.push({ node, parent })
      if (node.topologyNodes) collect(node.topologyNodes, node)
    }
  }
  collect(roots)
  return result
}

export function formatScreenshotNodeLabel(
  entry: MapNodeEntry,
  options: { dashboardMapNodeId?: string; mapOfDashboardLabel: string },
): string {
  const nodeName = entry.node.name ?? entry.node.id
  const parentName = entry.parent
    ? (entry.parent.name ?? entry.parent.id)
    : undefined
  const dashboardTag =
    entry.node.id === options.dashboardMapNodeId
      ? options.mapOfDashboardLabel
      : undefined
  return [nodeName, parentName, dashboardTag].filter(Boolean).join(' · ')
}

function findNodePath(
  items: TopologyNode[],
  targetId: string,
): TopologyNode[] | undefined {
  for (const node of items) {
    if (node.id === targetId) return [node]
    if (node.topologyNodes) {
      const childPath = findNodePath(node.topologyNodes, targetId)
      if (childPath) return [node, ...childPath]
    }
  }
  return undefined
}

function findMapBreadthFirst(seeds: TopologyNode[]): TopologyNode | undefined {
  let level = seeds
  while (level.length > 0) {
    const nextLevel: TopologyNode[] = []
    for (const node of level) {
      if (nodeHasMap(node)) return node
      if (node.topologyNodes) nextLevel.push(...node.topologyNodes)
    }
    level = nextLevel
  }
  return undefined
}

export function findNearestMapNodeInBranch(
  roots: TopologyNode[],
  targetNodeId: string,
): TopologyNode | undefined {
  const path = findNodePath(roots, targetNodeId)
  if (!path) return undefined

  const target = path.at(-1)!
  if (nodeHasMap(target)) return target
  const descendant = findMapBreadthFirst(target.topologyNodes ?? [])
  if (descendant) return descendant

  for (let index = path.length - 2; index >= 0; index--) {
    const ancestor = path[index]
    const visited = path[index + 1]
    const otherChildren = (ancestor.topologyNodes ?? []).filter(
      (child) => child.id !== visited.id,
    )
    const directChild = otherChildren.find(nodeHasMap)
    if (directChild) return directChild
    if (nodeHasMap(ancestor)) return ancestor
    const deeperDescendant = findMapBreadthFirst(
      otherChildren.flatMap((child) => child.topologyNodes ?? []),
    )
    if (deeperDescendant) return deeperDescendant
  }
  return undefined
}

export function resolveInitialScreenshotNodeId(options: {
  roots: TopologyNode[]
  mapNodes: TopologyNode[]
  dashboardMapNodeId?: string
  initialNodeId?: string
  lastCapturedNodeId?: string
  sessionNodeId?: string
}): string | undefined {
  const hasMap = (id?: string) =>
    Boolean(id && options.mapNodes.some((node) => node.id === id))

  if (hasMap(options.lastCapturedNodeId)) return options.lastCapturedNodeId
  if (hasMap(options.dashboardMapNodeId)) return options.dashboardMapNodeId

  if (options.initialNodeId) {
    const branchNode = findNearestMapNodeInBranch(
      options.roots,
      options.initialNodeId,
    )
    if (branchNode && hasMap(branchNode.id)) return branchNode.id
  }

  if (hasMap(options.sessionNodeId)) return options.sessionNodeId
  return options.mapNodes[0]?.id
}

export function findNearestDate(
  dates: Date[],
  targetDate: Date,
): Date | undefined {
  const target = targetDate.getTime()
  let best: Date | undefined
  let smallest = Infinity
  for (const date of dates) {
    const distance = Math.abs(date.getTime() - target)
    if (
      distance < smallest ||
      (distance === smallest && best && date.getTime() < best.getTime())
    ) {
      smallest = distance
      best = date
    }
  }
  return best
}

export function formatReportTimeComparison(
  mapDate: Date,
  reportDate: Date,
  t: TranslateFn,
): { isSame: boolean; text: string } {
  if (mapDate.getTime() === reportDate.getTime()) {
    return { isSame: true, text: t('dynamicReport.sameTimeAsReport') }
  }
  const hasSeconds =
    mapDate.getTime() % 60_000 !== 0 || reportDate.getTime() % 60_000 !== 0
  const sameDay =
    formatDisplayDate(mapDate, 'date') === formatDisplayDate(reportDate, 'date')
  const sameYear =
    formatDisplayDate(mapDate, 'year') === formatDisplayDate(reportDate, 'year')

  let format:
    'time' | 'timeSeconds' | 'shortDateTime' | 'dateTime' | 'dateTimeSeconds' =
    hasSeconds ? 'timeSeconds' : 'time'
  if (!sameDay && sameYear) {
    format = 'shortDateTime'
  } else if (!sameDay) {
    format = hasSeconds ? 'dateTimeSeconds' : 'dateTime'
  }
  return {
    isSame: false,
    text: t('dynamicReport.mapAndReportTime', {
      mapTime: formatDisplayDate(mapDate, format),
      reportTime: formatDisplayDate(reportDate, format),
    }),
  }
}

export function getElevationKind(
  elevation: NonNullable<Layer['elevation']>,
): 'depth' | 'elevation' {
  const units = elevation.units ?? ''
  if (/depth/i.test(units)) return 'depth'
  if (/elevation|height|altitude/i.test(units)) return 'elevation'
  const upper = elevation.upperValue ?? 0
  const lower = elevation.lowerValue ?? 0
  return upper <= 0 && lower < upper ? 'depth' : 'elevation'
}

function isSameLabel(first: string | undefined, second: string): boolean {
  if (!first) return false
  return first.trim().toLocaleLowerCase() === second.trim().toLocaleLowerCase()
}

function resolveLayerOrSource(
  nodeName: string,
  context: ScreenshotContext,
): string | undefined {
  const layerTitle = context.layerTitle?.trim()
  const groupTitle = context.groupTitle?.trim()
  const moduleId = context.moduleInstanceId?.trim()
  const source = context.source.trim()

  if (layerTitle && !isSameLabel(layerTitle, nodeName)) return layerTitle
  if (groupTitle && !isSameLabel(groupTitle, nodeName)) return groupTitle
  if (moduleId && !isSameLabel(moduleId, nodeName)) return moduleId
  if (!layerTitle && source && !isSameLabel(source, nodeName)) return source
  return undefined
}

function formatElevationValue(elevation: ScreenshotElevation): string {
  const rounded =
    Object.is(elevation.value, -0) || elevation.value === 0
      ? 0
      : Math.round(elevation.value * 100) / 100
  const unit = elevation.unit?.trim()
  return unit ? `${rounded} ${unit}` : String(rounded)
}

export function formatScreenshotCaption(
  nodeName: string,
  context: ScreenshotContext,
  t: TranslateFn,
): string {
  const layerOrSource = resolveLayerOrSource(nodeName, context)
  const levelText = context.elevation
    ? t(
        context.elevation.kind === 'depth'
          ? 'dynamicReport.screenshotDepth'
          : 'dynamicReport.screenshotElevation',
        { value: formatElevationValue(context.elevation) },
      )
    : undefined

  const parsedTime = new Date(context.validTime)
  const validTimeText = Number.isNaN(parsedTime.getTime())
    ? context.validTime
    : formatDisplayDate(
        parsedTime,
        parsedTime.getTime() % 60_000 !== 0
          ? 'dateTimeSecondsZone'
          : 'dateTimeZone',
      )

  return [nodeName, layerOrSource, levelText, validTimeText]
    .filter(Boolean)
    .join(', ')
}
