import type { TopologyNode } from '@deltares/fews-pi-requests'
import { formatDisplayDate } from '@/lib/date/formatDisplayDate'
import { i18n } from '@/plugins/i18n'
import { nodeHasMap } from '@/lib/topology/nodes'

export interface MapNodeEntry {
  node: TopologyNode
  parent?: TopologyNode
}

export interface ScreenshotElevation {
  value: number
  unit?: string
  /** The configuration names the levels depths */
  isDepth: boolean
}

export interface ScreenshotContext {
  source: string
  layerTitle?: string
  groupTitle?: string
  moduleInstanceId?: string
  elevation?: ScreenshotElevation
  /** Not the default aggregation; null without one */
  aggregation?: string | null
  /** Not the default ensemble member */
  ensembleMember?: string
  taskRun?: { name: string; timeZero?: number }
  validTime: string
}

/** Why a picture cannot be taken now */
export type ScreenshotBlocker =
  | 'loading'
  | 'noTimes'
  | 'hidden'
  | 'failed'
  | 'legendFailed'

export interface ScreenshotState {
  context?: ScreenshotContext
  blocker?: ScreenshotBlocker
}

export interface ReportTimeStatus {
  isSame: boolean
  text: string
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
  options: { dashboardMapNodeIds: string[]; mapOfDashboardLabel: string },
): string {
  const nodeName = entry.node.name ?? entry.node.id
  const parentName = entry.parent
    ? (entry.parent.name ?? entry.parent.id)
    : undefined
  const dashboardTag = options.dashboardMapNodeIds.includes(entry.node.id)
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

/**
 * The node itself or a node below it, else its siblings, else the other
 * children of its parents, from near to far.
 */
export function findNearestMapNodeInBranch(
  roots: TopologyNode[],
  targetNodeId: string,
): TopologyNode | undefined {
  const path = findNodePath(roots, targetNodeId)
  if (!path) return undefined

  const descendant = findMapBreadthFirst(path.slice(-1))
  if (descendant) return descendant

  for (let index = path.length - 2; index >= 0; index--) {
    const ancestor = path[index]
    const others = (ancestor.topologyNodes ?? []).filter(
      (child) => child !== path[index + 1],
    )
    const near = others.find(nodeHasMap)
    if (near) return near
    if (nodeHasMap(ancestor)) return ancestor
    const deeper = findMapBreadthFirst(others)
    if (deeper) return deeper
  }
  return undefined
}

/**
 * The node the dialog starts at: the last one captured, else the map of the
 * dashboard, else the nearest map in the branch of the node of the report,
 * else the last one chosen in this session, else the first one.
 */
export function resolveInitialScreenshotNodeId(options: {
  roots: TopologyNode[]
  mapNodes: TopologyNode[]
  dashboardMapNodeIds: string[]
  initialNodeId?: string
  lastCapturedNodeId?: string
  sessionNodeId?: string
}): string | undefined {
  const hasMap = (id?: string) =>
    Boolean(id && options.mapNodes.some((node) => node.id === id))

  if (hasMap(options.lastCapturedNodeId)) return options.lastCapturedNodeId
  // The map of the node of the report goes before the other maps
  const dashboardMaps = options.dashboardMapNodeIds.filter(hasMap)
  if (dashboardMaps.length > 0) {
    return (
      dashboardMaps.find((id) => id === options.initialNodeId) ??
      dashboardMaps[0]
    )
  }

  const nearest = options.initialNodeId
    ? findNearestMapNodeInBranch(options.roots, options.initialNodeId)
    : undefined
  if (nearest) return nearest.id

  if (hasMap(options.sessionNodeId)) return options.sessionNodeId
  return options.mapNodes[0]?.id
}

/** Says whether the map has the time of the report, and else both times */
export function formatReportTimeStatus(
  mapDate: Date,
  reportDate: Date,
  t: TranslateFn,
): ReportTimeStatus {
  if (mapDate.getTime() === reportDate.getTime()) {
    return { isSame: true, text: t('dynamicReport.sameTimeAsReport') }
  }
  const dates = [mapDate, reportDate]
  const [mapDay, reportDay] = dates.map((date) =>
    formatDisplayDate(date, 'date'),
  )
  const format = mapDay === reportDay ? 'time' : 'dateTime'
  const [mapTime, reportTime] = dates.map((date) =>
    formatDisplayDate(
      date,
      dates.some(hasSeconds) ? `${format}Seconds` : format,
    ),
  )
  return {
    isSame: false,
    text: t('dynamicReport.mapAndReportTime', { mapTime, reportTime }),
  }
}

function hasSeconds(date: Date): boolean {
  return date.getTime() % 60_000 !== 0
}

/**
 * The first name that adds something to the name of the node. The id of the
 * layer is only for a layer without a title.
 */
function resolveLayerOrSource(
  nodeName: string,
  context: ScreenshotContext,
): string | undefined {
  const normalize = (name: string) => name.trim().toLocaleLowerCase()
  return [
    context.layerTitle,
    context.groupTitle,
    context.moduleInstanceId,
    context.layerTitle ? undefined : context.source,
  ].find((name) => name?.trim() && normalize(name) !== normalize(nodeName))
}

// As the elevation slider shows it: with its sign, which depends on the axis
function formatElevation(
  { value, unit, isDepth }: ScreenshotElevation,
  t: TranslateFn,
): string {
  const number = new Intl.NumberFormat(i18n.global.locale.value, {
    maximumFractionDigits: 3,
    signDisplay: 'negative',
    useGrouping: false,
  }).format(value)
  return t(
    isDepth ? 'dynamicReport.screenshotDepth' : 'dynamicReport.screenshotLevel',
    { value: [number, unit?.trim()].filter(Boolean).join(' ') },
  )
}

/** What the user chose in the dialog instead of the default */
function formatChoices(
  { aggregation, ensembleMember, taskRun }: ScreenshotContext,
  t: TranslateFn,
): (string | undefined)[] {
  return [
    aggregation === null
      ? t('dynamicReport.screenshotNotAggregated')
      : undefined,
    aggregation
      ? t('dynamicReport.screenshotAggregation', { value: aggregation })
      : undefined,
    ensembleMember
      ? t('dynamicReport.screenshotEnsembleMember', { value: ensembleMember })
      : undefined,
    taskRun
      ? t('dynamicReport.screenshotTaskRun', {
          value: [
            taskRun.name,
            taskRun.timeZero === undefined
              ? undefined
              : formatDisplayDate(taskRun.timeZero, 'dateTimeZone'),
          ]
            .filter(Boolean)
            .join(' '),
        })
      : undefined,
  ]
}

/** Node, layer or source, level and valid time in the display time zone */
export function formatScreenshotCaption(
  nodeName: string,
  context: ScreenshotContext,
  t: TranslateFn,
): string {
  const validTime = new Date(context.validTime)
  return [
    nodeName,
    resolveLayerOrSource(nodeName, context),
    context.elevation ? formatElevation(context.elevation, t) : undefined,
    ...formatChoices(context, t),
    formatDisplayDate(
      validTime,
      hasSeconds(validTime) ? 'dateTimeSecondsZone' : 'dateTimeZone',
    ),
  ]
    .filter(Boolean)
    .join(', ')
}
