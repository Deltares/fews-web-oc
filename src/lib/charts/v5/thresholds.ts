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
import { findMarkSource, findMarkUnit } from './chartMarks'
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
  /** Empty for a series without one, undefined while it is not known */
  unit: string | undefined
  /** Whether the range of the axis has to include it */
  scaled: boolean
  /** The edge of the plot with its text */
  textAnchor: 'start' | 'end'
  /** Whether the text may go to the other edge, where there can be more room */
  textFlip: boolean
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

const LINE_WIDTH = 2
/** The part of a line with its own color, between the two of the outline */
const CORE_WIDTH = LINE_WIDTH / 3

type Scales = ReturnType<typeof getYScales>

/**
 * With an axis on both sides the text is beside its own one, as nothing else
 * says which of them the line belongs to.
 */
function getTextPlace(
  scaleId: string,
  scales: Scales,
  labelPosition: ThresholdLine['labelPosition'],
): Pick<ThresholdLevel, 'textAnchor' | 'textFlip'> {
  const positions = new Map(
    scales.map(({ id, axis }, index) => [id, getYAxisPosition(axis, index)]),
  )
  const hasBothSides = new Set(positions.values()).size > 1
  const side = hasBothSides ? positions.get(scaleId) : labelPosition
  return {
    textAnchor: side === 'left' ? 'start' : 'end',
    textFlip: !hasBothSides,
  }
}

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
    const unit = findMarkUnit(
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
          ...getTextPlace(scaleId, scales, threshold.labelPosition),
          ...other,
          // Another series with this level can be loaded earlier
          unit: other?.unit ?? unit,
          scaled: position < scaledCount || (other?.scaled ?? false),
          sources: [...(other?.sources ?? []), { item, threshold }],
        })
      }
    }
  }
  return [...levels.values()]
}

/** Not under the legend, unless the side says which axis the line belongs to */
function getFreePlace(
  { textAnchor, textFlip }: ThresholdLevel,
  legendSide: 'left' | 'right' | undefined,
): Pick<ThresholdLevel, 'textAnchor' | 'textFlip'> {
  if (!textFlip || !legendSide) return { textAnchor, textFlip }
  return {
    textAnchor: legendSide === 'left' ? 'end' : 'start',
    textFlip: false,
  }
}

/** Without the colon the value of "Level 1" would read as "1 3.2" */
function endName(name: string): string {
  return /\d$/.test(name) ? `${name}:` : name
}

/**
 * The lines, which come after the series so they are drawn over bars and areas.
 * Levels with the same value are one line, with the names of the visible ones.
 * When there is no free place for all texts, the highest levels have theirs; the
 * legend has all of them.
 *
 * `legendSide` is where a legend lies over the plot, which would cover a text.
 * Without `hasUnitRoom` the units are only in the legend, also different ones.
 */
export function createThresholdMarks(
  levels: ThresholdLevel[],
  hiddenIds: ReadonlySet<string>,
  {
    legendSide,
    hasUnitRoom = true,
  }: { legendSide?: 'left' | 'right'; hasUnitRoom?: boolean } = {},
): RuleMark[] {
  const texts = formatValues(levels)
  const getPlace = ({ scaleId, value }: ThresholdLevel) => `${scaleId} ${value}`
  const visible = levels.filter(({ id }) => !hiddenIds.has(id))
  const units = new Set(levels.map(({ unit }) => unit))
  units.delete(undefined)
  const showUnit = hasUnitRoom && units.size > 1
  return levels.map((level, index) => {
    const together = visible.filter(
      (other) => getPlace(other) === getPlace(level),
    )
    const { id, scaleId, value, name, color, unit } = level
    const names = together.map((other) => other.name).filter(Boolean)
    return rule({
      id,
      scale: scaleId,
      value,
      stroke: color,
      strokeWidth: LINE_WIDTH,
      outline: true,
      // Short, so it fits beside the texts of T0 and Now. One unit for all is
      // in the legend, and often in the title of the axis.
      text: [endName(names.join(' / ')), texts[index], showUnit && unit]
        .filter(Boolean)
        .join(' '),
      ...getFreePlace(level, legendSide),
      // Only the name in the legend
      label: name || `${value}`,
      legendGroup: LEGEND_GROUP,
      visible: together[0] === level,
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

interface LevelSymbols {
  /** As in the plot, with the outline of a color that is hard to see */
  own: LegendEntry['symbol']
  /** Between those of other levels, without room for an outline */
  inStack: LineSymbol
}

function getLevelSymbols(entry: LegendEntry | undefined): LevelSymbols {
  const symbol = entry?.symbol.type === 'rule' ? entry.symbol : undefined
  const { stroke, outline } = symbol ?? {}
  const line: LineSymbol = { type: 'line', stroke, strokeWidth: LINE_WIDTH }
  if (!outline) return { own: line, inStack: line }
  return {
    own: {
      type: 'composite',
      parts: [
        { ...line, stroke: outline },
        { ...line, strokeWidth: CORE_WIDTH },
      ],
    },
    inStack: { ...line, stroke: outline },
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
    const listed = new Map<string, LegendLevel>()
    const lines: LineSymbol[] = []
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
      const { own, inStack } = getLevelSymbols(children.get(id))
      lines.push(inStack)
      listed.set(key, {
        id: rowId,
        name: levelName,
        value,
        symbol: own,
        hidden,
        lineIds: [id],
        groupId,
      })
    }
    const levels = [...listed.values()]
    const itemName = section.group?.name ?? name
    return {
      id: groupId === undefined ? entry.id : `${entry.id}:${groupId}`,
      name: itemName,
      shortName: itemName,
      unit: '',
      symbol:
        lines.length === 1
          ? levels[0].symbol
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
