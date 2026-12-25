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
import type { Series } from '@/lib/timeseries/timeSeries'
import { findMarkSource, getMarkUnit } from './chartMarks'
import type { LegendItem } from './legend'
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
        const scaled =
          position < scaledCount || (levels.get(id)?.scaled ?? false)
        levels.set(id, {
          id,
          scaleId,
          value,
          name,
          color: color || undefined,
          unit,
          ...levels.get(id),
          scaled,
        })
      }
    }
  }
  return [...levels.values()]
}

/**
 * The lines, which come after the series so they are drawn over bars and areas.
 * This is the one place for the label in the plot and the outline of a line,
 * once `rule()` has options for them.
 */
export function createThresholdMarks(
  levels: ThresholdLevel[],
  hiddenIds: ReadonlySet<string>,
): RuleMark[] {
  return levels.map(({ id, scaleId, value, name, color }) =>
    rule({
      id,
      scale: scaleId,
      value,
      stroke: color,
      // Only the name in the legend
      label: name || `${value}`,
      legendGroup: LEGEND_GROUP,
      visible: !hiddenIds.has(id),
    }),
  )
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

/** All with as many decimals as the most precise one */
function formatValues(levels: ThresholdLevel[]): string[] {
  const texts = levels.map(({ value }) => `${value}`)
  if (texts.some((text) => text.includes('e'))) return texts
  const decimals = Math.max(
    0,
    ...texts.map((text) => text.split('.')[1]?.length ?? 0),
  )
  return levels.map(({ value }) => value.toFixed(decimals))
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

/** The one entry for all thresholds, with the levels from high to low */
export function getThresholdLegendItem(
  entries: readonly LegendEntry[],
  levels: ThresholdLevel[],
  hiddenIds: ReadonlySet<string>,
  name: string,
): LegendItem | undefined {
  const entry = entries.find(isThresholdEntry)
  if (!entry) return undefined

  const children = new Map(entry.children.map((child) => [child.id, child]))
  const texts = formatValues(levels)
  const listed = new Map<
    string,
    LegendLevel & { symbol: LineSymbol; order: number }
  >()
  for (const [index, level] of levels.entries()) {
    const value = level.unit ? `${texts[index]} ${level.unit}` : texts[index]
    // The same level on both axes is listed once
    const key = JSON.stringify([level.name, value])
    const child = children.get(level.id)
    const hidden = hiddenIds.has(level.id)
    const other = listed.get(key)
    if (other) {
      other.lineIds.push(level.id)
      other.hidden &&= hidden
      continue
    }
    listed.set(key, {
      id: level.id,
      name: level.name,
      value,
      symbol: toLineSymbol(child),
      hidden,
      lineIds: [level.id],
      order: level.value,
    })
  }
  const sorted = [...listed.values()].sort((a, b) => b.order - a.order)
  const lines = sorted.map(({ symbol }) => symbol)
  return {
    id: entry.id,
    name,
    shortName: name,
    unit: '',
    symbol:
      lines.length === 1
        ? lines[0]
        : // Drawn from the bottom up
          { type: 'stack', parts: lines.slice(-4).reverse() },
    hidden: sorted.every(({ hidden }) => hidden),
    interactive: !entry.disabled,
    markIds: [],
    levels: sorted.map(({ order: _order, ...level }) => level),
  }
}
