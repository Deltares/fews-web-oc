import {
  rule,
  type AutoscaleContext,
  type AutoscalePolicy,
  type HandleCache,
  type LegendEntry,
  type RuleMark,
} from '@deltares/fews-web-oc-charts'
import { getThresholdValues } from '@/lib/charts/thresholds'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { ThresholdLine } from '@/lib/charts/types/ThresholdLine'
import type { Series } from '@/lib/timeseries/timeSeries'
import { findMarkSource, getMarkUnit } from './chartMarks'
import type { LegendItem } from './legend'
import type { LevelGroups, ThresholdGroup } from './thresholdGroups'
import { getYAxisPosition, getYScaleId, getYScales } from './yScales'

/** One line in the plot, also when several series have it */
export interface ThresholdLevel {
  id: string
  scaleId: string
  value: number
  name: string
  color?: string
  unit: string
  /** Whether the range of the axis has to include it */
  scaled: boolean
  /** The configured thresholds that it is for */
  sources: { item: ChartSeries; threshold: ThresholdLine }[]
}

/** A level in the list of the legend */
export interface LegendLevel {
  id: string
  name: string
  /** With the unit */
  value: string
  symbol: LegendEntry['symbol']
  hidden: boolean
  /** Its lines: two when it is on both axes */
  lineIds: string[]
  /** Hides the lines only as part of this group; undefined as a whole */
  groupId?: string
}

/** Not a word, as series with the same name share an entry of the legend */
const LEGEND_GROUP = 'weboc:thresholds'
const LEGEND_ID = `group:${encodeURIComponent(LEGEND_GROUP)}`

/** The part of the range between a threshold and the edge of the plot */
const HEADROOM = 0.05

type Scales = ReturnType<typeof getYScales>

/** The axes for the thresholds of a series: its own one if not configured */
function getScaleIds(item: ChartSeries, scales: Scales): string[] {
  const { thresholdAxis } = item
  if (thresholdAxis === 'none') return []
  const matching = scales.filter(
    ({ axis }, index) =>
      thresholdAxis === 'both' ||
      getYAxisPosition(axis, index) === thresholdAxis,
  )
  // An axis that the chart does not have would hide a level without a word
  const ids =
    matching.length > 0
      ? matching.map(({ id }) => id)
      : [getYScaleId(item, scales)]
  // The library only draws rules on these
  return ids.filter(
    (id) => scales.find((scale) => scale.id === id)?.axis.kind === 'value',
  )
}

export function getThresholdLevels(
  config: ChartConfig,
  resources: Record<string, Series>,
): ThresholdLevel[] {
  const scales = getYScales(config.yAxis)
  const levels = new Map<string, ThresholdLevel>()

  for (const [index, item] of config.series.entries()) {
    const thresholds = (item.thresholds ?? []).filter(({ value }) =>
      Number.isFinite(value),
    )
    if (thresholds.length === 0) continue
    // The first ones, in the order of the configuration
    const scaledCount = getThresholdValues(
      thresholds,
      item.thresholdAxisScaling,
    ).length
    const unit = getMarkUnit(
      findMarkSource(`${index}:${item.id}`, config, resources),
    )
    for (const scaleId of getScaleIds(item, scales)) {
      for (const [position, threshold] of thresholds.entries()) {
        const { value, description, color } = threshold
        const name = description.trim()
        const id = `threshold:${scaleId}:${value}:${encodeURIComponent(name)}`
        const other = levels.get(id)
        levels.set(id, {
          id,
          scaleId,
          value,
          name,
          color: color || undefined,
          unit,
          ...other,
          scaled: position < scaledCount || (other?.scaled ?? false),
          sources: [...(other?.sources ?? []), { item, threshold }],
        })
      }
    }
  }
  return [...levels.values()]
}

/**
 * The lines, which come after the series so they are drawn over bars and areas.
 * Of levels with the same value only the first visible one is drawn.
 * This is the one place for the label in the plot and the outline of a line,
 * once `rule()` has options for them.
 */
export function createThresholdMarks(
  levels: ThresholdLevel[],
  hiddenIds: ReadonlySet<string>,
): RuleMark[] {
  const drawn = new Set<string>()
  return levels.map(({ id, scaleId, value, name, color }) => {
    const place = `${scaleId} ${value}`
    const visible = !hiddenIds.has(id) && !drawn.has(place)
    if (visible) drawn.add(place)
    return rule({
      id,
      scale: scaleId,
      value,
      stroke: color,
      // Only the name in the legend
      label: name || `${value}`,
      legendGroup: LEGEND_GROUP,
      visible,
    })
  })
}

/** Room beside a threshold at the edge, where half of its line is cut off */
function addHeadroom(
  [min, max]: [number, number],
  values: readonly number[],
): [number, number] {
  const room = (max - min) * HEADROOM
  // Not below zero for e.g. precipitation
  const lowest = min >= 0 ? Math.max(0, min - room) : min - room
  return [
    values.includes(min) ? lowest : min,
    values.includes(max) ? max + room : max,
  ]
}

function createThresholdAutoscale(
  scaled: string,
  fallback: string,
  configured: string,
) {
  const scaledValues: number[] = JSON.parse(scaled)
  const fallbackValues: number[] = JSON.parse(fallback)
  const configuredRange: number[] = JSON.parse(configured)
  const policy: AutoscalePolicy = ({ data }: AutoscaleContext) => {
    const thresholds =
      data || configuredRange.length ? scaledValues : fallbackValues
    const values = [...(data ?? configuredRange).map(Number), ...thresholds]
    return addHeadroom([Math.min(...values), Math.max(...values)], thresholds)
  }
  return { policy, update() {} }
}

/**
 * The range of an axis with its thresholds, and undefined without them. Without
 * data that is the configured range or else that of the thresholds, also with
 * `no thresholds`: a line says nothing on an axis without numbers.
 *
 * The same function as long as the values are the same, because another one
 * makes the library leave the range that it keeps during a zoom in time.
 */
export function getThresholdAutoscale(
  scaleId: string,
  visibleLevels: ThresholdLevel[],
  configuredRange: readonly number[] | undefined,
  handles: HandleCache,
): AutoscalePolicy | undefined {
  const levels = visibleLevels.filter((level) => level.scaleId === scaleId)
  if (levels.length === 0) return undefined
  const toValues = (list: ThresholdLevel[]) =>
    JSON.stringify([...new Set(list.map(({ value }) => value))])
  const scaled = levels.filter((level) => level.scaled)
  return handles.use(
    `autoscale:${scaleId}`,
    createThresholdAutoscale,
    toValues(scaled),
    toValues(scaled.length > 0 ? scaled : levels),
    JSON.stringify(configuredRange ?? []),
  ).policy
}

export function isThresholdEntry(entry: Pick<LegendEntry, 'id'>): boolean {
  return entry.id === LEGEND_ID
}

const MAX_SHARED_DECIMALS = 2
/** FEWS can have 152.09999 for 152.1, as a number of single precision */
const PRECISION = 7

/** With the same decimals, but one precise level gives the others no zeros */
function formatValues(levels: ThresholdLevel[]): string[] {
  const values = levels.map(({ value }) => Number(value.toPrecision(PRECISION)))
  const texts = values.map(String)
  if (texts.some((text) => text.includes('e'))) return texts
  const counts = texts.map((text) => text.split('.')[1]?.length ?? 0)
  const shared = Math.min(MAX_SHARED_DECIMALS, Math.max(0, ...counts))
  return values.map((value, index) =>
    value.toFixed(Math.max(shared, counts[index])),
  )
}

type LineSymbol = Extract<LegendEntry['symbol'], { type: 'line' }>

/** The color as in the plot, which can differ from the configured one */
function toLineSymbol(entry: LegendEntry | undefined): LineSymbol {
  const symbol = entry?.symbol
  return {
    type: 'line',
    stroke: symbol?.type === 'rule' ? symbol.stroke : undefined,
    strokeWidth: 2,
  }
}

export interface ThresholdLegendOptions {
  groups: LevelGroups
  isHidden: (lineId: string, groupId?: string) => boolean
  /** Of the entry for all thresholds, or for those without a group */
  name: string
}

interface LegendSection {
  group?: ThresholdGroup
  levels: ThresholdLevel[]
  /** Above the levels, when the entry itself does not have the name */
  heading?: string
}

/** One for each group; one for all thresholds with fewer than two groups */
function getLegendSections(
  levels: ThresholdLevel[],
  groupsOfLevels: LevelGroups,
): LegendSection[] {
  const getGroups = ({ id }: ThresholdLevel) => groupsOfLevels.get(id) ?? []
  const groups = new Map(
    levels.flatMap(getGroups).map((group) => [group.id, group]),
  )
  const ungrouped = levels.filter((level) => getGroups(level).length === 0)
  if (groups.size < 2) {
    const [group] = groups.values()
    return [
      { levels, heading: ungrouped.length === 0 ? group?.name : undefined },
    ]
  }
  const sections: LegendSection[] = [...groups.values()].map((group) => ({
    group,
    levels: levels.filter((level) =>
      getGroups(level).some(({ id }) => id === group.id),
    ),
  }))
  return ungrouped.length > 0 ? [...sections, { levels: ungrouped }] : sections
}

/** The entries for the thresholds, with their levels from high to low */
export function getThresholdLegendItems(
  entries: readonly LegendEntry[],
  allLevels: ThresholdLevel[],
  { groups, isHidden, name }: ThresholdLegendOptions,
): LegendItem[] {
  const entry = entries.find(isThresholdEntry)
  if (!entry) return []

  const children = new Map(entry.children.map((child) => [child.id, child]))
  const texts = new Map(
    formatValues(allLevels).map((text, index) => [allLevels[index].id, text]),
  )
  const rowIds = new Set<string>()

  return getLegendSections(allLevels, groups).map((section) => {
    const groupId = section.group?.id
    const listed = new Map<string, LegendLevel & { symbol: LineSymbol }>()
    const sorted = [...section.levels].sort((a, b) => b.value - a.value)
    for (const { id, name: levelName, unit } of sorted) {
      const value = [texts.get(id), unit].filter(Boolean).join(' ')
      // The same level on both axes is listed once
      const key = JSON.stringify([levelName, value])
      const hidden = isHidden(id, groupId)
      const other = listed.get(key)
      if (other) {
        other.lineIds.push(id)
        other.hidden &&= hidden
        continue
      }
      // A level in several groups has a row in each of them
      const rowId = rowIds.has(id) ? `${id}@${groupId}` : id
      rowIds.add(rowId)
      listed.set(key, {
        id: rowId,
        name: levelName,
        value,
        symbol: toLineSymbol(children.get(id)),
        hidden,
        lineIds: [id],
        groupId,
      })
    }
    const levels = [...listed.values()]
    const lines = levels.map(({ symbol }) => symbol)
    const itemName = section.group?.name ?? name
    return {
      id: groupId === undefined ? entry.id : `${entry.id}:${groupId}`,
      name: itemName,
      shortName: itemName,
      unit: '',
      symbol:
        lines.length === 1
          ? lines[0]
          : // Drawn from the bottom up
            { type: 'stack', parts: lines.slice(-4).reverse() },
      hidden: levels.every(({ hidden }) => hidden),
      interactive: !entry.disabled,
      markIds: [],
      levels,
      levelsHeading: section.heading,
    }
  })
}
