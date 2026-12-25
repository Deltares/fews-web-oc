/**
 * What goes into the image of a v5 chart besides the plot: title, lines of
 * text, unit, legend, fonts and file name. The plot itself is drawn by
 * `plotToPng` of the charts library.
 */
import type {
  LegendEntry,
  PlotImageFont,
  PlotImageLegendItem,
} from '@deltares/fews-web-oc-charts'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import { getAxisTimeZone } from '@/lib/charts/timeZone'
import {
  findMarkSource,
  getMarkUnit,
  toMarkId,
  type MarkSource,
} from '@/lib/charts/v5/chartMarks'
import {
  getLegendSymbol,
  getMarkEntries,
  isNamedEntry,
  type LegendItem,
} from '@/lib/charts/v5/legend'
import { isThresholdEntry } from '@/lib/charts/v5/thresholds'
import { getTimeZoneShortName } from '@/components/ui/date-time/conversion'
import { formatDisplayDate } from '@/lib/date/formatDisplayDate'
import { getDisplayTimeZone, toDisplayDateTime } from '@/lib/date/timeZone'
import { formatRunDate } from '@/lib/runs/format'
import {
  countRunIndexes,
  getLegendRunIndexes,
  getRunIndex,
  type DisplayRun,
} from '@/lib/runs/displayRuns'
import { getSeriesName } from '@/lib/series/seriesHeaderName'
import type { Series } from '@/lib/timeseries/timeSeries'

type Translate = (
  key: string,
  named?: Record<string, unknown>,
  plural?: number,
) => string

export interface PlotImageContext {
  config: ChartConfig
  series: Record<string, Series>
  /** Title of the display; else that of the chart or its axes */
  title?: string
  /** The runs of the display; only those of visible series are named */
  runs?: DisplayRun[]
  /** Says which numbers in series names are run numbers */
  forecastLegend?: string
  /** Ids of the marks that are visible, in the legend or not */
  visibleIds: string[]
  /** The period of the time axis as shown, also when zoomed */
  period?: [Date, Date]
  selectedTime?: Date
  /**
   * What a legend entry has at the selected time, or why it has no value;
   * undefined when the plot has a label for that
   */
  getValueText?: (entryId: string) => string | undefined
  /** The thresholds in the legend, with the colors of these entries */
  getThresholdItems?: (entries: readonly LegendEntry[]) => LegendItem[]
  /** Whether the axis titles are drawn, which can name the unit */
  hasAxisTitles: boolean
  /** Some series of the chart could not be loaded */
  incomplete?: boolean
  now: Date
  locale: string
}

type VisibleSeries = MarkSource

// More than this make the image mostly text
const MAX_LOCATIONS = 5
const MAX_LEGEND_ENTRIES = 40
// From here the legend is long, so the image gets wider and lower
const MANY_SERIES = 20
const MAX_NAMES_OF_RUN = 3

/** The series behind a mark, with the name it has in the legend */
function findSeries(
  markId: string,
  { config, series }: PlotImageContext,
): VisibleSeries | undefined {
  const source = findMarkSource(markId, config, series)
  if (!source || source.item.visibleInLegend === false) return source
  const name = getSeriesName(source.item, series)
  return { ...source, item: { ...source.item, name } }
}

function unique(values: (string | undefined)[]): string[] {
  return [...new Set(values.filter((value): value is string => !!value))]
}

/**
 * The run of a series, by its task run, or else by the run number the app
 * reads in its name. Without a task run its loaded values must also be of the
 * T0 of that run: an observed series can have such a number in its name.
 */
function findRun(
  { item, resources }: VisibleSeries,
  runs: DisplayRun[],
  legendIndexes: Set<number>,
) {
  if (item.taskRunId) {
    return runs.find((run) => run.taskRunId === item.taskRunId)
  }
  const index = getRunIndex(item, legendIndexes)
  if (index === undefined || resources.length === 0) return undefined
  return runs.find(
    (run) =>
      run.index === index &&
      resources.every(
        ({ header }) => header.forecastDate?.getTime() === run.t0.getTime(),
      ),
  )
}

/**
 * A line per run of the visible series. A run is only named on its own when
 * all series are of it; else by its number or the names of its series, and
 * left out when neither says clearly which series are meant.
 */
function getRunLines(
  visible: VisibleSeries[],
  unknownSeries: boolean,
  { config, runs = [], forecastLegend, locale }: PlotImageContext,
  t: Translate,
): { lines: string[]; runs: DisplayRun[] } {
  const legendIndexes = getLegendRunIndexes(forecastLegend)
  // As in the plot, where T0 has its number when there are more runs
  const severalRuns =
    runs.length > 1 || countRunIndexes(config.series, forecastLegend) > 1
  const namesOfRun = new Map<DisplayRun, string[]>()
  const withoutRun: string[] = []
  for (const series of visible) {
    const { name } = series.item
    const run = findRun(series, runs, legendIndexes)
    if (!run) withoutRun.push(name)
    else namesOfRun.set(run, [...(namesOfRun.get(run) ?? []), name])
  }
  const shown = runs.filter((run) => namesOfRun.has(run))
  const forAll = shown.length === 1 && !withoutRun.length && !unknownSeries

  const lines = shown.flatMap((run) => {
    const line = (key: string, series?: string) => {
      const text = t(key, {
        index: run.index,
        series,
        name: run.name,
        t0: formatRunDate(run.t0, locale),
      })
      return run.isCurrent === false
        ? `${text}, ${t('workflow.nonCurrent')}`
        : text
    }
    if (forAll) {
      return line(
        severalRuns && run.index !== undefined
          ? 'charts.image.indexedRun'
          : 'charts.image.run',
      )
    }
    // A series without a name cannot be told from the others
    if (namesOfRun.get(run)!.includes('')) return []

    const names = unique(namesOfRun.get(run)!)
    const others = [
      ...withoutRun,
      ...shown.flatMap((other) =>
        other === run ? [] : namesOfRun.get(other)!,
      ),
    ]
    const number = `[${run.index}]`
    if (
      run.index !== undefined &&
      names.every((name) => name.includes(number)) &&
      !others.some((name) => name.includes(number))
    ) {
      return line('charts.image.indexedRun')
    }
    if (
      names.length > MAX_NAMES_OF_RUN ||
      names.some((name) => others.includes(name))
    ) {
      return []
    }
    return line('charts.image.seriesRun', names.join(', '))
  })
  return { lines, runs: shown }
}

function formatDateTime(date: Date, locale: string) {
  return formatDisplayDate(date, 'tableDateTime', locale)
}

const WEEK = 7 * 24 * 60 * 60 * 1000

/**
 * "CET (Europe/Amsterdam)", or "CET / CEST (…)" when the clock changes in the
 * period
 */
function formatTimeZone([start, end]: [Date, Date], locale: string) {
  const zone = getAxisTimeZone()
  // No zone keeps a change shorter than a week
  const weeks = Math.ceil((end.getTime() - start.getTime()) / WEEK)
  const samples = Array.from(
    { length: weeks },
    (_, week) => new Date(start.getTime() + week * WEEK),
  )
  const names = [...samples, end].map((date) =>
    getTimeZoneShortName(date, getDisplayTimeZone(), locale),
  )
  const short = unique(names).slice(0, 2).join(' / ')
  return short && short !== zone ? `${short} (${zone})` : zone
}

/** The unit of the visible series, when no axis title says it */
function getUnitCaption(
  visible: VisibleSeries[],
  { config, hasAxisTitles }: PlotImageContext,
): string | undefined {
  const units = unique(visible.map(getMarkUnit))
  const titles = hasAxisTitles ? (config.yAxis ?? []) : []
  const missing = units.filter(
    (unit) =>
      !titles.some(
        (axis) =>
          axis.unit === unit ||
          [`(${unit})`, `[${unit}]`].some((text) => axis.label?.includes(text)),
      ),
  )
  return missing.length ? missing.join(', ') : undefined
}

export interface PlotImageText {
  title: string
  lines: string[]
  unit?: string
  /** The runs of visible series */
  runs: DisplayRun[]
  /** The time of a vertical profile */
  profileTime?: Date
}

/** The title, or else the labels of the value axes, which tell charts apart */
export function getChartName(config: ChartConfig, title?: string): string {
  const labels = unique((config.yAxis ?? []).map((axis) => axis.label))
  return title || config.title || labels.join(', ')
}

/**
 * The name of one of the charts of a display, different from that of the
 * others, for its image and file
 */
export function getChartImageTitle(
  subplot: ChartConfig,
  subplots: ChartConfig[],
  title: string,
): string {
  if (subplots.length < 2) return title
  const label = (config: ChartConfig) =>
    unique((config.yAxis ?? []).map((axis) => axis.label)).join(', ')
  const own = label(subplot)
  const isUnique = subplots.filter((other) => label(other) === own).length < 2
  const name =
    own && isUnique
      ? own
      : `${own} ${subplots.indexOf(subplot) + 1}`.trimStart()
  return [title, name].filter(Boolean).join(' – ')
}

function getLocationLine(visible: VisibleSeries[], t: Translate) {
  const locations = unique(
    visible.flatMap(({ resources }) =>
      resources.map(({ header }) => header.location),
    ),
  )
  if (!locations.length) return []
  const shown = locations.slice(0, MAX_LOCATIONS).join(', ')
  const more = locations.length - MAX_LOCATIONS
  const text =
    more > 0 ? `${shown}, ${t('charts.image.more', { count: more })}` : shown
  return t('charts.image.location', { locations: text }, locations.length)
}

/** The texts of the image. A line without its data is left out. */
export function getPlotImageText(
  context: PlotImageContext,
  t: Translate,
): PlotImageText {
  const { config, period, locale } = context
  const found = context.visibleIds.map((id) => findSeries(id, context))
  const visible = found.flatMap((item) => item ?? [])
  // The time the values of a vertical profile are of
  const profileTime = visible
    .flatMap(({ resources }) => resources)
    .find((resource) => resource.profileTime)?.profileTime
  const runs = profileTime
    ? { lines: [], runs: [] }
    : getRunLines(visible, found.includes(undefined), context, t)

  const lines = [getLocationLine(visible, t), runs.lines].flat()
  if (period) {
    const [start, end] = period.map((date) => formatDateTime(date, locale))
    lines.push(
      t('charts.image.period', { start, end }),
      t('charts.image.timeZone', { zone: formatTimeZone(period, locale) }),
    )
  }
  if (profileTime) {
    lines.push(
      t('charts.image.time', { time: formatRunDate(profileTime, locale) }),
    )
  }
  if (context.incomplete) lines.push(t('charts.someLoadFailed'))
  lines.push(
    t('charts.image.madeOn', { date: formatRunDate(context.now, locale) }),
  )

  return {
    title: getChartName(config, context.title),
    lines,
    unit: getUnitCaption(visible, context),
    runs: runs.runs,
    profileTime,
  }
}

/** The marks of the series behind the visible entries */
export function getVisibleMarkIds(entries: readonly LegendEntry[]): string[] {
  return entries
    .filter((entry) => !isThresholdEntry(entry))
    .flatMap(getMarkEntries)
    .filter((entry) => entry.visibility !== 'hidden')
    .map((entry) => toMarkId(entry.id))
}

function getShownEntries(entries: readonly LegendEntry[]) {
  return entries.filter(
    (entry) =>
      isNamedEntry(entry) &&
      !isThresholdEntry(entry) &&
      entry.visibility !== 'hidden',
  )
}

/** Each visible level, as an image has no list to open */
function getThresholdLegend(items: LegendItem[]): PlotImageLegendItem[] {
  const levels = new Map(
    items
      .flatMap((item) => item.levels ?? [])
      .filter(({ hidden }) => !hidden)
      // Once when it is in several groups
      .map((level) => [level.lineIds.join(), level]),
  )
  return [...levels.values()].map(({ name, value, symbol }) => ({
    label: name ? `${name}: ${value}` : value,
    symbol,
  }))
}

/**
 * The visible series with their full names, and how many are left out. With
 * the values that the plot does not show: see `getValueText` in the context.
 * The levels of the thresholds come last.
 */
export function getPlotImageLegend(
  entries: readonly LegendEntry[],
  t: Translate,
  {
    getValueText,
    getThresholdItems,
  }: Pick<PlotImageContext, 'getValueText' | 'getThresholdItems'> = {},
): PlotImageLegendItem[] {
  const shown = getShownEntries(entries)
  const items: PlotImageLegendItem[] = shown
    .slice(0, MAX_LEGEND_ENTRIES)
    .map((entry) => {
      const value = getValueText?.(entry.id)
      return {
        label: value ? `${entry.label}: ${value}` : entry.label,
        symbol: getLegendSymbol(entry),
      }
    })
  const more = shown.length - MAX_LEGEND_ENTRIES
  if (more > 0) {
    items.push({ label: t('charts.image.moreSeries', { count: more }) })
  }
  return [...items, ...getThresholdLegend(getThresholdItems?.(entries) ?? [])]
}

/** The width of the image of a plot of `plotWidth` */
export function getImageWidth(
  plotWidth: number,
  entries: readonly LegendEntry[],
): number {
  const minimum = getShownEntries(entries).length > MANY_SERIES ? 1200 : 640
  return Math.max(Math.ceil(plotWidth), minimum)
}

const MAX_NAME_LENGTH = 120
// Names that Windows keeps for devices, also with an extension
const RESERVED_NAME = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i

/** Cuts off at a whole character, also of an emoji of several code points */
function truncate(text: string, length: number): string {
  let result = ''
  for (const { segment } of new Intl.Segmenter().segment(text)) {
    if (result.length + segment.length > length) break
    result += segment
  }
  return result
}

/** Windows does not allow a name that starts or ends with a dot or space */
function trimDotsAndSpaces(text: string): string {
  const isKept = (character: string) => character !== '.' && character !== ' '
  const characters = [...text]
  const start = characters.findIndex(isKept)
  if (start === -1) return ''
  return characters.slice(start, characters.findLastIndex(isKept) + 1).join('')
}

/** "Water level 2026-12-24 1300.png", without characters a file cannot have */
export function getImageFileName(title: string, date?: Date): string {
  const cleaned = title
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ')
  const name = trimDotsAndSpaces(truncate(cleaned, MAX_NAME_LENGTH))
  const time = date
    ? toDisplayDateTime(date).toFormat('yyyy-MM-dd HHmm')
    : undefined
  const base = RESERVED_NAME.test(name) ? `_${name}` : name || 'chart'
  return `${[base, time].filter(Boolean).join(' ')}.png`
}

const unquote = (family: string) => family.trim().replace(/^["']|["']$/g, '')

/**
 * The font files of the first family of `fontFamily` that the style sheets of
 * the page declare, as an image cannot use the web fonts of the page.
 */
export function getImageFonts(
  fontFamily: string,
  styleSheets: ArrayLike<CSSStyleSheet> = document.styleSheets,
): PlotImageFont[] {
  const family = unquote(fontFamily.split(',')[0])
  const fonts: PlotImageFont[] = []

  const visit = (sheet: CSSStyleSheet) => {
    let rules: CSSRuleList
    try {
      rules = sheet.cssRules
    } catch {
      // A style sheet of another origin cannot be read
      return
    }
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSImportRule) {
        if (rule.styleSheet) visit(rule.styleSheet)
        continue
      }
      if (!(rule instanceof CSSFontFaceRule)) continue
      const value = (name: string) => rule.style.getPropertyValue(name).trim()
      const url = /url\(\s*["']?([^"')]+)/.exec(value('src'))?.[1]
      if (!url || unquote(value('font-family')) !== family) continue
      fonts.push({
        family,
        source: new URL(url, sheet.href ?? document.baseURI).href,
        weight: value('font-weight') || 'normal',
        style: value('font-style') || 'normal',
      })
    }
  }

  Array.from(styleSheets).forEach(visit)
  return fonts
}

export function canCopyImage(): boolean {
  return (
    globalThis.isSecureContext &&
    typeof navigator.clipboard?.write === 'function' &&
    typeof globalThis.ClipboardItem === 'function'
  )
}
