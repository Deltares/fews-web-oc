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
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getAxisTimeZone } from '@/lib/charts/timeZone'
import { getLegendSymbol, isNamedEntry } from '@/lib/charts/v5/legend'
import { getTimeZoneShortName } from '@/components/ui/date-time/conversion'
import { formatDisplayDate } from '@/lib/date/formatDisplayDate'
import { getDisplayTimeZone, toDisplayDateTime } from '@/lib/date/timeZone'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import { formatRunDate } from '@/lib/runs/format'
import { findRunIndex } from '@/lib/runs/runIndex'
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
  /** Ids of the marks that are visible, in the legend or not */
  visibleIds: string[]
  /** The period of the time axis as shown, also when zoomed */
  period?: [Date, Date]
  /** The time of a vertical profile */
  profileTime?: Date
  selectedTime?: Date
  /** Whether the axis titles are drawn, which can name the unit */
  hasAxisTitles: boolean
  /** Some series of the chart could not be loaded */
  incomplete?: boolean
  now: Date
  locale: string
}

interface VisibleSeries {
  item: ChartSeries
  resources: Series[]
}

/** The series and loaded values behind a mark, from its id "index:id[:n]" */
function findSeries(
  markId: string,
  config: ChartConfig,
  series: Record<string, Series>,
): VisibleSeries | undefined {
  const index = Number.parseInt(markId, 10)
  const item = config.series[index]
  const prefix = `${index}:${item?.id}`
  if (!item || (markId !== prefix && !markId.startsWith(`${prefix}:`))) return

  const suffix = markId.slice(prefix.length + 1)
  const ids = suffix ? [item.dataResources[Number(suffix)]] : item.dataResources
  const resources = ids.flatMap((id) => {
    const resource =
      series[id] ??
      Object.values(series).find(
        (candidate) => candidate.ensemble?.requestKey === id,
      )
    return resource ? [resource] : []
  })
  return { item, resources }
}

function unique(values: (string | undefined)[]): string[] {
  return [...new Set(values.filter((value): value is string => !!value))]
}

/** The runs that visible series are of */
function getVisibleRuns(
  visible: VisibleSeries[],
  runs: DisplayRun[],
): DisplayRun[] {
  const indexes = new Set(runs.flatMap((run) => run.index ?? []))
  return runs.filter((run) =>
    visible.some(({ item, resources }) => {
      if (item.taskRunId) return item.taskRunId === run.taskRunId
      const index = findRunIndex(item.name, indexes)
      if (index !== undefined) return index === run.index
      return resources.some(
        ({ header }) => header.forecastDate?.getTime() === run.t0.getTime(),
      )
    }),
  )
}

function getRunLines(
  runs: DisplayRun[],
  t: Translate,
  locale: string,
): string[] {
  const line = (run: DisplayRun, key: string) =>
    t(key, {
      index: run.index,
      name: run.name,
      t0: formatRunDate(run.t0, locale),
    })
  if (runs.length === 1) return [line(runs[0], 'charts.image.run')]
  // Without a number there is no telling which series is of which run
  if (runs.some((run) => run.index === undefined)) return []
  return runs.map((run) => line(run, 'charts.image.indexedRun'))
}

function formatDateTime(date: Date, locale: string) {
  return formatDisplayDate(date, 'tableDateTime', locale)
}

/** "CET (Europe/Amsterdam)"; only the name when the period spans two offsets */
function formatTimeZone([start, end]: [Date, Date], locale: string) {
  const zone = getAxisTimeZone()
  const short = (date: Date) =>
    getTimeZoneShortName(date, getDisplayTimeZone(), locale)
  const name = short(start)
  return name && name === short(end) && name !== zone
    ? `${name} (${zone})`
    : zone
}

/** The unit of the visible series, when no axis title says it */
function getUnitCaption(
  visible: VisibleSeries[],
  { config, hasAxisTitles }: PlotImageContext,
): string | undefined {
  const units = unique(
    visible.map(
      ({ item, resources }) => item.unit || resources[0]?.header.unit,
    ),
  )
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
  runs: DisplayRun[]
}

/** The texts of the image. A line without its data is left out. */
export function getPlotImageText(
  context: PlotImageContext,
  t: Translate,
): PlotImageText {
  const { config, series, period, profileTime, locale } = context
  const visible = context.visibleIds.flatMap(
    (id) => findSeries(id, config, series) ?? [],
  )
  const locations = unique(
    visible.flatMap(({ resources }) =>
      resources.map(({ header }) => header.location),
    ),
  )
  const runs = profileTime ? [] : getVisibleRuns(visible, context.runs ?? [])
  const lines: string[] = []
  if (locations.length) {
    lines.push(
      t(
        'charts.image.location',
        { locations: locations.join(', ') },
        locations.length,
      ),
    )
  }
  lines.push(...getRunLines(runs, t, locale))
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

  const axisLabels = unique((config.yAxis ?? []).map((axis) => axis.label))
  return {
    title: context.title || config.title || axisLabels.join(', '),
    lines,
    unit: getUnitCaption(visible, context),
    runs,
  }
}

/** The marks behind the visible entries; marks of one name are one entry */
export function getVisibleMarkIds(entries: readonly LegendEntry[]): string[] {
  return entries
    .filter((entry) => entry.visibility !== 'hidden')
    .flatMap((entry) =>
      entry.children.length ? getVisibleMarkIds(entry.children) : entry.id,
    )
}

/** The visible series with their full names */
export function getPlotImageLegend(
  entries: readonly LegendEntry[],
): PlotImageLegendItem[] {
  return entries
    .filter((entry) => isNamedEntry(entry) && entry.visibility !== 'hidden')
    .map((entry) => ({ label: entry.label, symbol: getLegendSymbol(entry) }))
}

const MAX_NAME_LENGTH = 120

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
    .slice(0, MAX_NAME_LENGTH)
  const name = trimDotsAndSpaces(cleaned)
  const time = date
    ? toDisplayDateTime(date).toFormat('yyyy-MM-dd HHmm')
    : undefined
  return `${[name || 'chart', time].filter(Boolean).join(' ')}.png`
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
