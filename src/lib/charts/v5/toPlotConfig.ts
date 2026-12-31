import { color as parseColor } from 'd3'
import { toMultiScaleDateLabel } from '@/lib/date'
import { getAxisTimeZone } from '@/lib/charts/timeZone'
import { i18n } from '@/plugins/i18n'
import {
  axis,
  type AlignGroup,
  band,
  bandScale,
  bar,
  createEnsemble,
  createTable,
  degreesScale,
  ensemble,
  handleCache,
  highlight,
  linearScale,
  line,
  series as seriesMark,
  text,
  timeScale,
  type AutoscalePolicy,
  type AxisHandle,
  type BandMark,
  type BarMark,
  type CrosshairHandle,
  type EnsembleInput,
  type EnsembleMark,
  type EnsembleMemberMetadata,
  type MarkerSymbol,
  type LineMark,
  type HandleCache,
  type PlotConfig,
  type ScaleHandle,
  type SeriesMark,
  type SeriesOptions,
  type SeriesStore,
  type TextMark,
  type ThemeMode,
} from '@deltares/fews-web-oc-charts'
import type { ChartAxis } from '@/lib/charts/types/ChartAxis'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { ChartsSettings } from '@/lib/topology/componentSettings'
import type { Series } from '@/lib/timeseries/timeSeries'
import {
  createSeriesLookup,
  getSeriesName,
} from '@/lib/series/seriesHeaderName'
import {
  getCachedBarLayout,
  type BarLayoutOptions,
  type PlacedBars,
} from './barLayout'
import { END_LABEL_SIZE, type EndLabel, type UprightLabel } from './endLabels'
import {
  countSolidGroups,
  getBarGroups,
  getBarSeries,
  getValuesByTime,
} from './barRows'
import { getBarTableRows, type BarTableRows } from './barTableRows'
import { setBarRows } from './barTooltip'
import {
  createThresholdMarks,
  getThresholdAutoscale,
  type ThresholdLevel,
} from './thresholds'
import {
  getYAxisPosition,
  getYScaleId,
  getYScales,
  type YScale,
} from './yScales'
import { addRunToName } from './legend'
import { isReliableData } from '@/lib/charts/dataFromResources'

export interface ToPlotConfigOptions {
  domain?: [Date, Date]
  locale?: string
  theme?: ThemeMode
  colorContrast?: PlotConfig['colorContrast']
  themeElement?: Element
  verticalProfile?: boolean
  plugins?: PlotConfig['plugins']
  /** Crosshair the ensemble member highlight follows, including its snapping. */
  crosshair?: CrosshairHandle
  sharedTimeScale?: ScaleHandle<'time'>
  sharedElevationScale?: ScaleHandle<'linear'>
  align?: AlignGroup
  autoMargins?: boolean
  isBrush?: boolean
  /** The chart has a Now line or T0 mark in its period */
  hasTimeLabels?: boolean
  /**
   * The least margins, for the buttons in the top right corner of the chart.
   * Without a width they are not beside the plot, which then takes that room
   */
  corner?: { width: number; height: number }
  /** Reuse one cache per plot; omitted for one-off configuration builds. */
  handles?: HandleCache
  /** Drawn as lines over the whole width; omitted for none */
  thresholds?: ThresholdLevel[]
  /** Ids of those that are hidden in the legend, so the axes leave them out */
  hiddenThresholds?: ReadonlySet<string>
  /** Marks that are hidden in the legend, so other bars get their room */
  hiddenMarks?: ReadonlySet<string>
  /** The numbers of the runs at the ends of their lines */
  endLabels?: EndLabel[]
  /** The labels of T0 that have no room beside their line */
  uprightLabels?: UprightLabel[]
  /** In pixels, to know how many bars there is room for; undefined at first */
  plotWidth?: number
  /** Has the numbers of the runs, to know which bars are of one run */
  forecastLegend?: string
  /** False leaves different units out of the names in a small chart */
  hasThresholdUnitRoom?: boolean
}

type PlotMark =
  | BandMark
  | BarMark
  | EnsembleMark
  | SeriesMark
  | LineMark
  | TextMark

type MarkContext = {
  chartSeries: ChartSeries[]
  stores: Readonly<Record<string, SeriesStore>>
  resources: Record<string, Series>
  yScales: YScale[]
  handles: HandleCache
  verticalProfile: boolean
  hiddenMarks?: ReadonlySet<string>
  forecastLegend?: string
  view: BarLayoutOptions['view']
  plotWidth: number | undefined
  isDark: boolean
  /** Of which the bars are drawn: all at once, at the first series */
  barAxes: Set<string>
  ensembleMarks: EnsembleMark[]
}

/** From the bottom to the top of the plot, whatever the values are */
export const LABEL_SCALE = 'labels'

/**
 * Of the fill of the bars of the runs after the first one: the lightest is just
 * to be seen by itself, and the first run through all of them.
 */
const LIGHT_FILLS = [0.35, 0.22, 0.16, 0.14, 0.12]
/** And of those of the first run that are over others of that run */
const OVERLAID_FILL = 0.65

export function toPlotConfig(
  config: ChartConfig,
  stores: Readonly<Record<string, SeriesStore>>,
  settings:
    | ChartsSettings['timeSeriesChart']
    | ChartsSettings['verticalProfileChart'],
  options: ToPlotConfigOptions = {},
  resources: Record<string, Series> = {},
): PlotConfig {
  const handles = options.handles ?? handleCache()
  return handles.collect(() =>
    buildPlotConfig(config, stores, settings, options, resources, handles),
  )
}

function buildPlotConfig(
  config: ChartConfig,
  stores: Readonly<Record<string, SeriesStore>>,
  settings:
    | ChartsSettings['timeSeriesChart']
    | ChartsSettings['verticalProfileChart'],
  options: ToPlotConfigOptions,
  resources: Record<string, Series>,
  handles: HandleCache,
): PlotConfig {
  const xAxis =
    config.xAxis?.find((candidate) =>
      ['bottom', 'top'].includes(candidate.position ?? 'bottom'),
    ) ??
    ({
      kind: options.verticalProfile ? 'value' : 'time',
      position: 'bottom',
    } satisfies ChartAxis)
  const yScales = getYScales(config.yAxis)
  const xScale =
    (!options.verticalProfile && options.sharedTimeScale) ||
    createScale('x', xAxis, options, handles, options.domain)
  const scales: Record<string, ScaleHandle> = { x: xScale }
  const directions: Record<string, 'x' | 'y'> = { x: 'x' }

  const autoscales = getAutoscales(yScales, options, handles)
  for (const { id, axis: yAxis } of yScales) {
    scales[id] =
      (options.verticalProfile &&
        id === 'y0' &&
        options.sharedElevationScale) ||
      createScale(id, yAxis, options, handles, undefined, autoscales.get(id))
    directions[id] = 'y'
  }

  const { uprightLabels = [] } = options
  if (uprightLabels.length > 0) {
    scales[LABEL_SCALE] = handles.use(`scale:${LABEL_SCALE}`, linearScale, {
      defaultDomain: [0, 1],
      autoscale: 'fixed',
      nice: false,
    })
    directions[LABEL_SCALE] = 'y'
  }

  const { thresholds = [], hiddenThresholds = new Set() } = options
  const [start, end] = toNumberRange(options.domain ?? xAxis.domain) ?? [
    -Infinity,
    Infinity,
  ]
  const { marks, ensembleMarks } = createMarks(
    config.series,
    stores,
    resources,
    yScales,
    handles,
    { ...options, view: options.isBrush ? 'brush' : [start, end] },
  )

  return {
    title: config.title,
    autoMargins: options.autoMargins ?? true,
    axisLayout: 'inset',
    background: 'canvas',
    clipMarks: true,
    margins: getV5PlotMargins(settings, options),
    align: options.align,
    theme: options.theme ?? 'auto',
    colorContrast: options.colorContrast ?? 'auto',
    themeElement: options.themeElement,
    scales,
    directions,
    axes: createAxes(xAxis, yScales, settings, options, handles, autoscales),
    marks: [
      ...marks,
      ...createThresholdMarks(thresholds, hiddenThresholds, {
        legendSide: getLegendSide(settings.legend.placement),
        hasUnitRoom: options.hasThresholdUnitRoom,
      }),
      ...(options.endLabels ?? []).map(createEndLabel),
      ...uprightLabels.map(createUprightLabel),
    ],
    plugins: createPlugins(ensembleMarks, options, handles),
  }
}

/** Without a name, so it is not in the legend */
function createEndLabel({
  id,
  text: content,
  yScale,
  time,
  value,
  dx,
  dy,
  color,
}: EndLabel): TextMark {
  return text({
    id,
    x: 'x',
    y: yScale,
    xValues: [time],
    yValues: [value],
    textValues: [content],
    dx,
    dy,
    textAnchor: 'start',
    dominantBaseline: 'central',
    fill: color,
    fontSize: END_LABEL_SIZE,
    fontWeight: 700,
  })
}

/** From the top of the plot down along the line of its T0 */
const createUprightLabel = ({
  id,
  text: content,
  time,
  height,
  side,
  color,
}: UprightLabel): TextMark =>
  text({
    id: `t0-label:${id}`,
    x: 'x',
    y: LABEL_SCALE,
    xValues: [time],
    yValues: [height],
    textValues: [content],
    // Turned to the left, so along the text is up and below it is to the right
    angle: -90,
    dx: -4,
    dy: side === 'right' ? 8 : -8,
    textAnchor: 'end',
    dominantBaseline: 'central',
    fill: color,
    fontSize: END_LABEL_SIZE,
    fontWeight: 600,
  })

/** The side of a legend on the plot; undefined above or under it */
function getLegendSide(
  placement: ChartsSettings['timeSeriesChart']['legend']['placement'],
): 'left' | 'right' | undefined {
  if (placement === 'above chart' || placement === 'under chart') {
    return undefined
  }
  // Any other text is on the plot, at the side that the legend reads from it
  return placement.includes('right') ? 'right' : 'left'
}

/** The axes with visible thresholds, by scale id */
function getAutoscales(
  yScales: YScale[],
  { thresholds = [], hiddenThresholds }: ToPlotConfigOptions,
  handles: HandleCache,
): Map<string, AutoscalePolicy> {
  const visible = thresholds.filter(({ id }) => !hiddenThresholds?.has(id))
  return new Map(
    yScales.flatMap(({ id, axis }) => {
      const autoscale = getThresholdAutoscale(
        id,
        visible,
        axis.defaultDomain,
        handles,
      )
      return autoscale ? [[id, autoscale] as const] : []
    }),
  )
}

/** Adds a highlight of the hovered ensemble member when the chart has ensembles. */
function createPlugins(
  ensembleMarks: EnsembleMark[],
  options: ToPlotConfigOptions,
  handles: HandleCache,
): PlotConfig['plugins'] {
  if (options.isBrush || ensembleMarks.length === 0) return options.plugins
  // A plot without values has no crosshair, and the library does not accept a
  // highlight that follows a crosshair outside of the plot
  if (options.crosshair && !options.plugins?.includes(options.crosshair)) {
    return options.plugins
  }
  const ensembleHighlight = handles.use(
    'plugin:ensemble-highlight',
    highlight,
    {
      axis: options.verticalProfile ? 'y' : 'x',
      marks: ensembleMarks,
      crosshair: options.crosshair,
      // Make the traced member stand out from the other members
      width: 1.5,
      halo: 1,
    },
  )
  return [...(options.plugins ?? []), ensembleHighlight]
}

/** Of a plot without buttons or an axis at its right side */
const MARGIN_BESIDE_NOTHING = 12

export function getV5PlotMargins(
  settings:
    | ChartsSettings['timeSeriesChart']
    | ChartsSettings['verticalProfileChart'],
  options: Pick<
    ToPlotConfigOptions,
    'verticalProfile' | 'isBrush' | 'hasTimeLabels' | 'corner'
  > = {},
): NonNullable<PlotConfig['margins']> {
  const margins = {
    top: 25,
    right: 50,
    bottom: 40,
    left: 50,
  }

  if (options.verticalProfile) {
    margins.left = 70
    margins.right = 30
  }
  const hasTimeLabels = options.hasTimeLabels && !options.verticalProfile
  if (!settings.yAxis.yLabel || hasTimeLabels) {
    // Now and T0 are in the row of the axis titles: at 12 px they need 16 px,
    // and the titles at 14.4 px need 20 px. The rest is as in the v4 charts.
    margins.top = 20
  }
  if (settings.legend.placement.includes('under')) {
    margins.top = 40
    margins.bottom = 25
  }
  if (options.isBrush) {
    margins.top = 5
    margins.bottom = 25
  }

  if (options.corner?.width === 0) margins.right = MARGIN_BESIDE_NOTHING
  if (options.corner) {
    margins.right = Math.max(margins.right, options.corner.width)
    margins.top = Math.max(margins.top, options.corner.height)
  }

  return margins
}

function toNumberRange(
  range: readonly unknown[] | undefined,
): [number, number] | undefined {
  return range ? [Number(range[0]), Number(range[1])] : undefined
}

function createScale(
  id: string,
  axisConfig: ChartAxis,
  options: ToPlotConfigOptions,
  handles: HandleCache,
  zoomDomain?: [Date, Date],
  autoscale?: AutoscalePolicy,
): ScaleHandle {
  // A configured domain is the default domain, not a zoom, so a zoom reset
  // shows it again. A zoom is the explicit domain; the handle cache clears it
  // when the zoom is left out again.
  // Without either, the axis of a chart without values stays blank.
  const configuredDomain = toNumberRange(axisConfig.domain)
  const defaultDomain = configuredDomain ?? axisConfig.defaultDomain
  const zoom = toNumberRange(zoomDomain)
  const common = {
    ...(defaultDomain ? { defaultDomain } : {}),
    ...(autoscale ? { autoscale } : {}),
    ...(configuredDomain ? { autoscale: 'fixed' as const } : {}),
    ...(zoom ? { domain: zoom } : {}),
    includeZero: axisConfig.includeZero ?? false,
    nice: axisConfig.nice ?? true,
    reverse: axisConfig.reverse ?? false,
    locale: axisConfig.locale ?? options.locale ?? i18n.global.locale.value,
    timeZone: getAxisTimeZone(),
  }

  switch (axisConfig.kind) {
    case 'time':
      return handles.use(`scale:${id}`, timeScale, common)
    case 'degrees':
      return handles.use(`scale:${id}`, degreesScale, common)
    case 'band':
      return handles.use(`scale:${id}`, bandScale, {
        includeZero: common.includeZero,
        nice: common.nice,
        reverse: common.reverse,
        locale: common.locale,
        timeZone: common.timeZone,
      })
    default:
      return handles.use(`scale:${id}`, linearScale, common)
  }
}

function createAxes(
  xAxis: ChartAxis,
  yScales: YScale[],
  settings:
    | ChartsSettings['timeSeriesChart']
    | ChartsSettings['verticalProfileChart'],
  options: ToPlotConfigOptions,
  handles: HandleCache,
  autoscales: ReadonlyMap<string, AutoscalePolicy>,
): AxisHandle[] {
  const axes: AxisHandle[] = []

  if (settings.xAxis.enabled) {
    axes.push(createXAxis(xAxis, settings, options, handles))
  }

  if (!settings.yAxis.enabled || options.isBrush) return axes

  axes.push(...createYAxes(yScales, settings, options, handles, autoscales))
  return axes
}

function createXAxis(
  xAxis: ChartAxis,
  settings:
    | ChartsSettings['timeSeriesChart']
    | ChartsSettings['verticalProfileChart'],
  options: ToPlotConfigOptions,
  handles: HandleCache,
): AxisHandle {
  const locale = xAxis.locale ?? options.locale ?? i18n.global.locale.value
  return handles.use('axis:x', axis, 'x', {
    position: xAxis.position === 'top' ? 'top' : 'bottom',
    label: settings.xAxis.xLabel ? (xAxis.label ?? '') : '',
    unit: xAxis.unit ?? '',
    // Gridlines only on the value axis: a time x-axis gets none by default.
    grid:
      !options.isBrush &&
      settings.xAxis.xTicks &&
      (xAxis.showGrid ?? xAxis.kind !== 'time'),
    tickCount: settings.xAxis.xTicks ? 6 : 1,
    style: 'classic',
    locale,
    timeZone: getAxisTimeZone(),
    format: !settings.xAxis.xTicks
      ? () => ''
      : xAxis.kind === 'time'
        ? (value) => {
            const tick = new Date(Number(value))
            // Keep subsecond ticks distinct at high zoom.
            const ms = tick.getUTCMilliseconds()
            return ms
              ? '.' + String(ms).padStart(3, '0')
              : toMultiScaleDateLabel(tick, tick, locale)
          }
        : undefined,
  })
}

function createYAxes(
  yScales: YScale[],
  settings:
    | ChartsSettings['timeSeriesChart']
    | ChartsSettings['verticalProfileChart'],
  options: ToPlotConfigOptions,
  handles: HandleCache,
  autoscales: ReadonlyMap<string, AutoscalePolicy>,
): AxisHandle[] {
  const positions = yScales.map(({ axis }, index) =>
    getYAxisPosition(axis, index),
  )
  const hasLeftAxis = positions.includes('left')
  const showValues = settings.yAxis.yTicks
  return yScales.map(({ id, axis: yAxis }, index) => {
    const position = positions[index]
    const isPrimary = position === 'left' || (!hasLeftAxis && index === 0)
    return handles.use(`axis:${id}`, axis, id, {
      position,
      label: settings.yAxis.yLabel ? (yAxis.label ?? '') : '',
      unit: yAxis.unit ?? '',
      grid: showValues && (yAxis.showGrid ?? isPrimary),
      tickCount: showValues ? 6 : 1,
      style: 'classic',
      // Without data the thresholds still need the numbers
      whenEmpty: autoscales.has(id) ? 'blank' : 'blank-always',
      locale: yAxis.locale ?? options.locale ?? i18n.global.locale.value,
      timeZone: getAxisTimeZone(),
      format: showValues ? undefined : () => '',
    })
  })
}

export function hasRightYAxis(axes: ChartAxis[] | undefined): boolean {
  return getYScales(axes).some(
    ({ axis }, index) => getYAxisPosition(axis, index) === 'right',
  )
}

function createMarks(
  chartSeries: ChartSeries[],
  stores: Readonly<Record<string, SeriesStore>>,
  resources: Record<string, Series>,
  yScales: YScale[],
  handles: HandleCache,
  {
    verticalProfile = false,
    hiddenMarks,
    forecastLegend,
    plotWidth,
    theme,
    view,
  }: Pick<
    ToPlotConfigOptions,
    'verticalProfile' | 'hiddenMarks' | 'forecastLegend' | 'plotWidth' | 'theme'
  > &
    Pick<MarkContext, 'view'>,
): { marks: PlotMark[]; ensembleMarks: EnsembleMark[] } {
  const marks: PlotMark[] = []
  const context: MarkContext = {
    chartSeries,
    stores,
    resources,
    yScales,
    handles,
    verticalProfile,
    hiddenMarks,
    forecastLegend,
    view,
    plotWidth,
    isDark: theme === 'dark',
    barAxes: new Set<string>(),
    ensembleMarks: [],
  }

  // Series that are left out of the legend stay without a name
  const lookup = createSeriesLookup(resources)
  context.chartSeries = chartSeries.map((item) =>
    item.visibleInLegend === false
      ? item
      : { ...item, name: getSeriesName(item, lookup) || item.id },
  )
  for (const [seriesIndex, item] of context.chartSeries.entries()) {
    marks.push(...createMarksForItem(item, seriesIndex, context))
  }

  return { marks, ensembleMarks: context.ensembleMarks }
}

/** The place in the chart, then the series */
const getMarkId = (item: ChartSeries, seriesIndex: number) =>
  `${seriesIndex}:${item.id}`

function createMarksForItem(
  item: ChartSeries,
  seriesIndex: number,
  context: MarkContext,
): PlotMark[] {
  const { resources, yScales, handles, verticalProfile } = context
  if (item.visibleInPlot === false || item.type === 'dummy') return []
  const markId = getMarkId(item, seriesIndex)
  const yScale = getYScaleId(item, yScales)

  if (
    !verticalProfile &&
    item.type === 'line' &&
    item.dataResources.length === 1
  ) {
    const mark = createEnsembleMark(item, markId, yScale, resources, handles)
    if (mark) {
      context.ensembleMarks.push(mark)
      return createEnsembleMarks(item, mark, markId, yScale, context)
    }
  }
  if (item.type === 'area' && item.dataResources.length > 1) {
    const mark = createBandMark(item, markId, yScale, resources, handles)
    return mark ? [mark] : []
  }
  if (item.type === 'bar') {
    return createBarMarks(yScale, context)
  }

  const markerItem =
    item.type === 'marker' || item.marker !== undefined ? item : undefined
  return createSeriesMarks(item, markerItem, markId, yScale, context)
}

function createEnsembleMarks(
  item: ChartSeries,
  mark: EnsembleMark,
  markId: string,
  yScale: string,
  context: MarkContext,
): PlotMark[] {
  if (!item.marker) return [mark]
  const markerItem: ChartSeries = {
    ...item,
    type: 'marker',
    style: item.markerStyle ?? item.style,
  }
  return [
    mark,
    ...createSeriesMarks(markerItem, markerItem, markId, yScale, context),
  ]
}

function createEnsembleMark(
  item: ChartSeries,
  markId: string,
  yScale: string,
  resources: Record<string, Series>,
  handles: HandleCache,
): EnsembleMark | undefined {
  const members = Object.entries(resources).filter(
    ([, resource]) => resource.ensemble?.requestKey === item.dataResources[0],
  )
  if (members.length === 0) return undefined

  const values = members.map(([, resource]) =>
    getValuesByTime(resource.data ?? []),
  )
  const x = [...new Set(values.flatMap((data) => [...data.keys()]))].sort(
    (a, b) => a - b,
  )
  const rows: EnsembleInput = {
    x,
    members: values.map((data) =>
      x.map((time) => data.get(time) ?? Number.NaN),
    ),
  }
  const metadata = members.map(([id, resource]) => ({
    id,
    label: resource.ensemble!.memberId,
  }))
  const storeId = `${markId}:${JSON.stringify(metadata)}`
  const data = handles.use(`ensemble:${storeId}`, createEnsembleStore, {
    rows,
    metadata,
  })
  return handles.use(`mark:ensemble:${storeId}`, ensemble, data.store, {
    id: markId,
    x: 'x',
    y: yScale,
    label: getLabel(item),
    legendGroup:
      item.visibleInLegend === false
        ? undefined
        : nonEmptyLabel(getLabel(item)),
    visible: true,
    renderer: 'svg',
    members: {
      stroke: styleValue(item, 'stroke'),
      width: styleNumber(item, 'stroke-width', 1),
      opacity: 1,
      // The pattern of a run; with one run the members stay as they were
      strokeDasharray: item.runLabel
        ? styleValue(item, 'stroke-dasharray')
        : undefined,
    },
    spread: false,
    median: false,
    mean: false,
    control: false,
    exceedance: false,
  })
}

function createBandMark(
  item: ChartSeries,
  markId: string,
  yScale: string,
  resources: Record<string, Series>,
  handles: HandleCache,
): BandMark | undefined {
  const pairedData = getPairedData(item.dataResources, resources)
  if (!pairedData) return undefined
  return handles.use(`mark:${markId}`, band, {
    id: markId,
    x: 'x',
    y: yScale,
    label: item.visibleInLegend === false ? undefined : getLabel(item),
    legendGroup:
      item.visibleInLegend === false
        ? undefined
        : nonEmptyLabel(getLabel(item)),
    visible: true,
    xValues: pairedData.x,
    yValues: pairedData.y,
    fill: styleValue(item, 'fill'),
  })
}

/**
 * All bars of an axis: first the solid ones, so the light ones are over them.
 * How the bars of a series look follows from its run and its place in the chart,
 * and not from what is hidden.
 */
function createBarMarks(yScale: string, context: MarkContext): PlotMark[] {
  const { chartSeries, resources, yScales, barAxes, forecastLegend } = context
  if (barAxes.has(yScale)) return []
  barAxes.add(yScale)
  const groups = getBarGroups(
    getBarSeries(chartSeries, yScale, yScales, resources),
    forecastLegend,
  )
  const layout = getCachedBarLayout(context.handles, yScale, groups, {
    resources,
    forecastLegend,
    isHidden: (item) => isHidden(item, context),
    view: context.view,
    plotWidth: context.plotWidth,
  })
  const solidRuns = countSolidGroups(groups, forecastLegend)
  const bars = groups.flatMap((group, run) =>
    group.flatMap((item) => {
      const placed = layout.get(item)
      if (!placed) return []
      const getFill = () => {
        if (run >= solidRuns)
          return LIGHT_FILLS[run - solidRuns] ?? LIGHT_FILLS.at(-1)
        // Solid ones over each other would hide the lower ones
        return placed.isOverlaid ? OVERLAID_FILL : undefined
      }
      const own = getBarColor(item)
      // Else they can not be seen over solid ones of the same color
      const isShared = groups.some(
        (other) =>
          other !== group && other.some((bars) => getBarColor(bars) === own),
      )
      const color = isShared ? getShade(own, context.isDark) : own
      return [{ item, placed, fill: getFill(), color }]
    }),
  )
  const [solid, others] = [true, false].map((isSolid) =>
    bars.filter(({ fill }) => (fill === undefined) === isSolid),
  )
  return [
    // The short ones are in front of the long ones
    ...solid.toSorted((a, b) => b.placed.step - a.placed.step),
    ...others,
  ].map((bar) => createBarMark(bar, yScale, context))
}

const getItemMarkId = (item: ChartSeries, { chartSeries }: MarkContext) =>
  getMarkId(item, chartSeries.indexOf(item))

const isHidden = (item: ChartSeries, context: MarkContext) =>
  !!context.hiddenMarks?.has(getItemMarkId(item, context))

const getBarColor = (item: ChartSeries) =>
  styleValue(item, 'fill') ?? styleValue(item, 'stroke')

/** Somewhat darker, or lighter in the dark theme */
function getShade(color: string | undefined, isDark: boolean) {
  const parsed = color ? parseColor(color) : null
  return (isDark ? parsed?.brighter() : parsed?.darker())?.formatHex() ?? color
}

interface DrawnBars {
  item: ChartSeries
  placed: PlacedBars
  /** The opacity of a light fill with a line around it; undefined for solid */
  fill: number | undefined
  color: string | undefined
}

function createBarMark(
  { item, placed, fill, color }: DrawnBars,
  yScale: string,
  context: MarkContext,
): BarMark {
  const { handles } = context
  const markId = getItemMarkId(item, context)
  const data = handles.use(`table:${markId}`, createBarStore, {
    rows: getBarTableRows(placed),
  })
  const look =
    fill === undefined
      ? {
          fill: styleValue(item, 'fill'),
          opacity: 1,
          stroke: styleValue(item, 'stroke'),
          strokeWidth: styleNumber(item, 'stroke-width', 1),
          symbol: undefined,
        }
      : {
          fill: color,
          opacity: fill,
          stroke: color,
          strokeWidth: placed.lineWidth,
          // The line of narrow bars is too thin to see in a symbol
          symbol: { strokeWidth: 1 },
        }
  return handles.use(`mark:${markId}`, bar, data.store, {
    id: markId,
    x: 'x',
    y: 'y',
    scales: { x: 'x', y: yScale },
    // Thousands of shapes make each zoom slow. An image of the plot has them.
    renderer: fill !== undefined && placed.isNarrow ? 'canvas' : 'svg',
    orientation: 'vertical',
    interval: { start: 'start', end: 'x' },
    groupPadding: placed.padding,
    layerPadding: 0,
    visible: !isHidden(item, context),
    label: item.visibleInLegend === false ? '' : getLabel(item),
    legendGroup:
      item.visibleInLegend === false
        ? undefined
        : nonEmptyLabel(getLabel(item)),
    ...look,
  })
}

function createSeriesMarks(
  item: ChartSeries,
  markerItem: ChartSeries | undefined,
  markId: string,
  yScale: string,
  context: MarkContext,
): (SeriesMark | LineMark)[] {
  const { stores, resources, handles, verticalProfile } = context
  const marks: (SeriesMark | LineMark)[] = []
  for (const [index, resourceId] of item.dataResources.entries()) {
    const store = stores[resourceId]
    const resource = resources[resourceId]
    if (verticalProfile ? !resource : !store) continue

    const options = createSeriesOptions(
      item,
      markerItem,
      `${markId}:${index}`,
      yScale,
    )
    if (verticalProfile) {
      marks.push(createProfileMark(resource, options))
    } else {
      marks.push(
        handles.use(`mark:${markId}:${index}`, seriesMark, store, options),
      )
    }
  }
  return marks
}

function createSeriesOptions(
  item: ChartSeries,
  markerItem: ChartSeries | undefined,
  id: string,
  yScale: string,
) {
  return {
    id,
    x: 'x',
    y: yScale,
    label: seriesLabel(item),
    legendGroup:
      item.visibleInLegend === false
        ? undefined
        : nonEmptyLabel(getLabel(item)),
    visible: true,
    line: createLineOptions(item),
    markers: markerItem
      ? {
          symbol: markerSymbol(markerItem.marker?.shape),
          size: markerItem.marker?.size ?? 9,
          fill: markerStyleValue(markerItem, 'fill'),
          stroke: markerStyleValue(markerItem, 'stroke'),
          strokeWidth: markerStyleNumber(markerItem, 'stroke-width', 1),
        }
      : false,
    area:
      item.type === 'area'
        ? {
            to: 0,
            fill: styleValue(item, 'fill'),
            opacity: 1,
          }
        : false,
  } satisfies SeriesOptions
}

function createLineOptions(item: ChartSeries) {
  if (item.type !== 'line' && item.type !== 'rule') return false
  return {
    stroke: styleValue(item, 'stroke'),
    width: styleNumber(item, 'stroke-width', 1),
    strokeDasharray: styleValue(item, 'stroke-dasharray'),
    strokeLinecap:
      styleValue(item, 'stroke-linecap') === 'round' ? 'round' : 'butt',
    strokeLinejoin: 'round',
  } satisfies Exclude<SeriesOptions['line'], boolean | undefined>
}

function createProfileMark(
  resource: Series,
  options: ReturnType<typeof createSeriesOptions>,
): LineMark {
  // Profile values can reverse with elevation; SeriesStore requires sorted x.
  const data = resource.data ?? []
  return line({
    ...options,
    xValues: data.map((event) =>
      event.x !== null && Number.isFinite(Number(event.x))
        ? Number(event.x)
        : null,
    ),
    yValues: data.map((event) =>
      event.y !== null && Number.isFinite(event.y) && isReliableData(event)
        ? event.y
        : null,
    ),
    line: options.line !== false,
    stroke: options.line ? options.line.stroke : undefined,
    strokeWidth: options.line ? options.line.width : undefined,
    strokeDasharray: options.line ? options.line.strokeDasharray : undefined,
    strokeLinecap: options.line ? options.line.strokeLinecap : undefined,
    strokeLinejoin: options.line ? options.line.strokeLinejoin : undefined,
    area: options.area || undefined,
  })
}

function getPairedData(
  resourceIds: string[],
  resources: Record<string, Series>,
):
  | {
      x: ([number, number] | null)[]
      y: ([number, number] | null)[]
    }
  | undefined {
  const [firstId, secondId] = resourceIds
  const first = resources[firstId]?.data
  const second = resources[secondId]?.data
  if (!first || !second) return undefined

  const firstByTime = getValuesByTime(first)
  const secondByTime = getValuesByTime(second)
  const x = [...new Set([...firstByTime.keys(), ...secondByTime.keys()])].sort(
    (a, b) => a - b,
  )

  const xRanges = x.slice(0, -1).map((time, index) => {
    return [time, x[index + 1]] as [number, number]
  })

  return {
    x: xRanges,
    y: x.slice(0, -1).map((time) => {
      const low = firstByTime.get(time)
      const high = secondByTime.get(time)
      return low === undefined ||
        high === undefined ||
        !Number.isFinite(low) ||
        !Number.isFinite(high)
        ? null
        : // The band mark needs an ascending pair; bounds may cross in the data
          [Math.min(low, high), Math.max(low, high)]
    }),
  }
}

function createEnsembleStore({
  rows,
  metadata,
}: {
  rows: EnsembleInput
  metadata: EnsembleMemberMetadata[]
}) {
  const store = createEnsemble(rows, { metadata, precision: 'float64' })
  let currentRows = rows
  return {
    store,
    update({ rows }: { rows?: Partial<EnsembleInput> }) {
      if (rows) {
        currentRows = { ...currentRows, ...rows }
        store.replace(currentRows)
      }
    },
  }
}

function createBarStore({ rows }: { rows: BarTableRows }) {
  const toTable = ({ x, start, y }: BarTableRows) => ({ x, start, y })
  const store = createTable(toTable(rows), { x: 'x' })
  setBarRows(store, rows)
  return {
    store,
    update({ rows }: { rows?: BarTableRows }) {
      if (!rows) return
      setBarRows(store, rows)
      store.replace(toTable(rows))
    },
  }
}

function markerSymbol(shape?: string): MarkerSymbol {
  switch (shape) {
    case 'triangle-up':
    case 'triangle-down':
    case 'triangle-left':
    case 'triangle-right':
    case 'cross':
    case 'diamond':
    case 'square':
    case 'star':
    case 'wye':
    case 'x':
    case 'plus':
    case 'rectangle':
      return shape
    default:
      return 'circle'
  }
}

function styleValue(item: ChartSeries, key: string) {
  const value = item.style[key as keyof typeof item.style]
  return typeof value === 'string' ? value : undefined
}

function styleNumber(item: ChartSeries, key: string, fallback: number) {
  const value = Number.parseFloat(styleValue(item, key) ?? '')
  return Number.isFinite(value) ? value : fallback
}

function markerStyleValue(item: ChartSeries, key: string) {
  const style = item.markerStyle ?? item.style
  const value = style[key as keyof typeof style]
  return typeof value === 'string' ? value : undefined
}

function markerStyleNumber(item: ChartSeries, key: string, fallback: number) {
  const value = Number.parseFloat(markerStyleValue(item, key) ?? '')
  return Number.isFinite(value) ? value : fallback
}

/**
 * Without a name the library shows the id of the mark, e.g. in the tooltip, so
 * a series without a name gets a space
 */
function seriesLabel(item: ChartSeries) {
  if (!item.name.trim()) return ' '
  return item.visibleInLegend === false ? '' : getLabel(item)
}

/** With what it says of the run, when the display has several */
export const getLabel = ({ name, runLabel }: ChartSeries) =>
  runLabel ? addRunToName(name, runLabel) : name

function nonEmptyLabel(label: string) {
  return label.trim() ? label : undefined
}
