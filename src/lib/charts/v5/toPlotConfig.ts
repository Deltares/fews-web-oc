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
  rule,
  series as seriesMark,
  text,
  timeScale,
  type AxisHandle,
  type AutoscalePolicy,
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
  type RuleMark,
  type ScaleHandle,
  type SeriesMark,
  type SeriesOptions,
  type SeriesStore,
  type TextMark,
  type ThemeMode,
  type TableInput,
} from '@deltares/fews-web-oc-charts'
import type { ChartAxis } from '@/lib/charts/types/ChartAxis'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { ChartsSettings } from '@/lib/topology/componentSettings'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { isReliableData } from '@/lib/charts/dataFromResources'
import {
  getThresholdLegendGroup,
  getThresholdValues,
  isUniqueThreshold,
  joinThresholdHeader,
} from '@/lib/charts/thresholds'
import type { ThresholdLine } from '@/lib/charts/types/ThresholdLine'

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
  /** Reuse one cache per plot; omitted for one-off configuration builds. */
  handles?: HandleCache
  /** Visibility persisted by threshold mark id across plot updates. */
  thresholdVisibility?: Readonly<Record<string, boolean>>
}

function getThresholds(
  chartSeries: ChartSeries[],
  resources: Record<string, Series>,
): ThresholdEntry[] {
  return chartSeries.flatMap((item) => {
    const seriesResources = item.dataResources.flatMap((resourceId) => {
      const directResource = resources[resourceId]
      if (directResource) return [directResource]
      return Object.values(resources).filter(
        (candidate) => candidate.ensemble?.requestKey === resourceId,
      )
    })
    const headerThresholds = seriesResources.flatMap(
      (resource) => resource.header?.thresholds ?? [],
    )
    const resource = seriesResources[0]
    return (item.thresholds ?? []).map((threshold) => ({
      item,
      threshold: joinThresholdHeader(threshold, headerThresholds),
      unit: item.unit || resource?.header?.unit || '',
    }))
  })
}

function getUniqueThresholds(thresholds: ThresholdEntry[]): ThresholdEntry[] {
  return thresholds.filter((entry, index) =>
    isUniqueThreshold(
      entry.threshold,
      index,
      thresholds.map(({ threshold }) => threshold),
    ),
  )
}

function getThresholdMarkId(threshold: ThresholdLine): string {
  return `threshold:${encodeURIComponent(threshold.groupId ?? 'Thresholds')}:${threshold.yAxisIndex}:${encodeURIComponent(threshold.id)}:${threshold.value}`
}

function thresholdLabelValue(value: number): number {
  return value + Math.max(Math.abs(value), 1) * Number.EPSILON * 16
}

function getThresholdAutoscalePolicy(
  chartSeries: ChartSeries[],
  thresholds: ThresholdEntry[],
  axisIndex: number,
  visibility: Readonly<Record<string, boolean>> = {},
  defaultDomain?: readonly number[],
): AutoscalePolicy | undefined {
  const axisThresholds = thresholds.filter(
    ({ threshold }) => threshold.yAxisIndex === axisIndex,
  )
  if (axisThresholds.length === 0) return undefined

  const labelValues = new Set(
    axisThresholds.map(({ threshold }) => thresholdLabelValue(threshold.value)),
  )
  return (context) => {
    const values = (context.visible ?? context.data ?? [])
      .map(Number)
      .filter((value) => Number.isFinite(value) && !labelValues.has(value))
    const thresholdValues = chartSeries.flatMap((item) => {
      const itemThresholds = axisThresholds.filter(
        (entry) => entry.item === item,
      )
      const includedValues = getThresholdValues(
        itemThresholds.map(({ threshold }) => threshold),
        item.thresholdAxisScaling,
      )
      return itemThresholds.flatMap(({ threshold }) =>
        includedValues.includes(threshold.value) &&
        visibility[getThresholdMarkId(threshold)] !== false
          ? [threshold.value]
          : [],
      )
    })
    const domain = [...(defaultDomain ?? []), ...values, ...thresholdValues]
    return domain.length > 0 ? domain : context.defaultDomain
  }
}

function createThresholdMarks(context: MarkContext): (RuleMark | TextMark)[] {
  const { thresholds, yScales, thresholdVisibility, xDomain } = context
  const uniqueThresholds = getUniqueThresholds(thresholds).filter(
    ({ threshold }) => yScales[threshold.yAxisIndex] !== undefined,
  )
  const offsets = getThresholdLabelOffsets(uniqueThresholds, yScales)

  return uniqueThresholds.flatMap(({ item, threshold, unit }) => {
    const yScale = yScales[threshold.yAxisIndex]?.id
    if (!yScale) return []

    const markId = getThresholdMarkId(threshold)
    const visible = thresholdVisibility[markId] !== false
    const legendGroup = getThresholdLegendGroup(threshold)
    const label = [
      `≥ ${threshold.value.toFixed(2)}`,
      unit,
      threshold.description,
    ]
      .filter(Boolean)
      .join(' ')
    const ruleMark = rule({
      id: markId,
      scale: yScale,
      value: threshold.value,
      stroke: threshold.color,
      strokeWidth: 1,
      label,
      legendGroup,
      visible,
    })

    const firstX = Number(xDomain[0] ?? 0)
    const lastX = Number(xDomain.at(-1) ?? firstX + 1)
    const labelOnLeft = threshold.labelPosition === 'left'
    const labelMarkId = `threshold-label:${markId}`
    const labelMark = text({
      id: labelMarkId,
      x: 'x',
      y: yScale,
      xValues: [labelOnLeft ? firstX : lastX],
      yValues: [thresholdLabelValue(threshold.value)],
      textValues: [label],
      fill: threshold.color,
      fontSize: 12,
      textAnchor: labelOnLeft ? 'start' : 'end',
      dx: labelOnLeft ? 4 : -4,
      dy: offsets.get(markId) ?? 0,
      legendGroup,
      visible,
    })

    return [ruleMark, labelMark]
  })
}

function getThresholdLabelOffsets(
  thresholds: ThresholdEntry[],
  yScales: YScale[],
): Map<string, number> {
  const offsets = new Map<string, number>()
  for (const { id: yScaleId } of yScales) {
    for (const alignment of ['left', 'right'] as const) {
      const nearbyThresholds = thresholds
        .filter(
          ({ threshold }) =>
            `y${threshold.yAxisIndex}` === yScaleId &&
            (threshold.labelPosition ?? 'right') === alignment,
        )
        .sort((a, b) => a.threshold.value - b.threshold.value)
      const values = nearbyThresholds.map(({ threshold }) => threshold.value)
      const range =
        Math.max(...values) - Math.min(...values) ||
        Math.max(...values.map(Math.abs), 1)
      let offset = 0
      let previousValue: number | undefined
      for (const { threshold } of nearbyThresholds) {
        if (
          previousValue !== undefined &&
          threshold.value - previousValue < range * 0.04
        ) {
          offset += 14
        } else {
          offset = 0
        }
        offsets.set(getThresholdMarkId(threshold), offset)
        previousValue = threshold.value
      }
    }
  }
  return offsets
}

type YScale = {
  id: string
  axis: ChartAxis
}

type PlotMark =
  | BandMark
  | BarMark
  | EnsembleMark
  | RuleMark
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
  stackedBarAxes: Set<string>
  ensembleMarks: EnsembleMark[]
  thresholds: ThresholdEntry[]
  thresholdVisibility: Readonly<Record<string, boolean>>
  xDomain: readonly (string | number)[]
  isBrush: boolean
}

type CreateMarksOptions = Pick<
  MarkContext,
  'chartSeries' | 'stores' | 'resources' | 'yScales' | 'handles' | 'thresholds'
> & {
  thresholdVisibility?: Readonly<Record<string, boolean>>
  verticalProfile?: boolean
  isBrush?: boolean
  xDomain?: readonly (string | number)[]
}

type ThresholdEntry = {
  item: ChartSeries
  threshold: ThresholdLine
  unit: string
}

export function toPlotConfig(
  config: ChartConfig,
  stores: Readonly<Record<string, SeriesStore>>,
  settings:
    ChartsSettings['timeSeriesChart'] | ChartsSettings['verticalProfileChart'],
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
    ChartsSettings['timeSeriesChart'] | ChartsSettings['verticalProfileChart'],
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
  const thresholds = getThresholds(config.series, resources)
  const xScale =
    (!options.verticalProfile && options.sharedTimeScale) ||
    createScale('x', xAxis, options, handles, options.domain)
  const scales: Record<string, ScaleHandle> = { x: xScale }
  const directions: Record<string, 'x' | 'y'> = { x: 'x' }

  for (const { id, axis: yAxis } of yScales) {
    const axisIndex = Number(id.slice(1))
    scales[id] =
      (options.verticalProfile &&
        id === 'y0' &&
        options.sharedElevationScale) ||
      createScale(
        id,
        yAxis,
        options,
        handles,
        undefined,
        getThresholdAutoscalePolicy(
          config.series,
          thresholds,
          axisIndex,
          options.thresholdVisibility,
          yAxis.defaultDomain,
        ),
      )
    directions[id] = 'y'
  }

  const { marks, ensembleMarks } = createMarks({
    chartSeries: config.series,
    stores,
    resources,
    yScales,
    handles,
    thresholds,
    ...options,
    xDomain: xScale.domain.get(),
  })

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
    axes: createAxes(xAxis, yScales, settings, options, handles),
    marks,
    plugins: createPlugins(ensembleMarks, options, handles),
  }
}

/** Adds a highlight of the hovered ensemble member when the chart has ensembles. */
function createPlugins(
  ensembleMarks: EnsembleMark[],
  options: ToPlotConfigOptions,
  handles: HandleCache,
): PlotConfig['plugins'] {
  if (options.isBrush || ensembleMarks.length === 0) return options.plugins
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

export function getV5PlotMargins(
  settings:
    ChartsSettings['timeSeriesChart'] | ChartsSettings['verticalProfileChart'],
  options: Pick<ToPlotConfigOptions, 'verticalProfile' | 'isBrush'> = {},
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
  if (!settings.yAxis.yLabel) {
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

  return margins
}

function getYScales(axes: ChartAxis[] = []): YScale[] {
  const configured = axes.filter((candidate) =>
    ['left', 'right'].includes(candidate.position ?? 'left'),
  )
  const defaults =
    configured.length > 0
      ? configured
      : [{ kind: 'value', position: 'left' } satisfies ChartAxis]

  return defaults.map((axis, index) => ({
    id: `y${index}`,
    axis,
  }))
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
  const configuredDomain = toNumberRange(axisConfig.domain)
  const zoom = toNumberRange(zoomDomain)
  const common = {
    defaultDomain: configuredDomain ?? axisConfig.defaultDomain ?? [0, 1],
    ...(configuredDomain ? { autoscale: 'fixed' as const } : {}),
    ...(!configuredDomain && autoscale ? { autoscale } : {}),
    ...(zoom ? { domain: zoom } : {}),
    includeZero: axisConfig.includeZero ?? false,
    nice: axisConfig.nice ?? true,
    reverse: axisConfig.reverse ?? false,
    locale: axisConfig.locale ?? options.locale ?? 'en',
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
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
    ChartsSettings['timeSeriesChart'] | ChartsSettings['verticalProfileChart'],
  options: ToPlotConfigOptions,
  handles: HandleCache,
): AxisHandle[] {
  const axes: AxisHandle[] = []

  if (settings.xAxis.enabled) {
    axes.push(createXAxis(xAxis, settings, options, handles))
  }

  if (!settings.yAxis.enabled || options.isBrush) return axes

  axes.push(...createYAxes(yScales, settings, options, handles))
  return axes
}

function createXAxis(
  xAxis: ChartAxis,
  settings:
    ChartsSettings['timeSeriesChart'] | ChartsSettings['verticalProfileChart'],
  options: ToPlotConfigOptions,
  handles: HandleCache,
): AxisHandle {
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
    locale: xAxis.locale ?? options.locale,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    ...(!settings.xAxis.xTicks ? { format: () => '' } : {}),
  })
}

function createYAxes(
  yScales: YScale[],
  settings:
    ChartsSettings['timeSeriesChart'] | ChartsSettings['verticalProfileChart'],
  options: ToPlotConfigOptions,
  handles: HandleCache,
): AxisHandle[] {
  const positions = yScales.map(({ axis }, index) =>
    getYAxisPosition(axis, index),
  )
  const hasLeftAxis = positions.includes('left')
  return yScales.map(({ id, axis: yAxis }, index) => {
    const position = positions[index]
    const isPrimary = position === 'left' || (!hasLeftAxis && index === 0)
    return handles.use(`axis:${id}`, axis, id, {
      position,
      label: settings.yAxis.yLabel ? (yAxis.label ?? '') : '',
      unit: yAxis.unit ?? '',
      grid: settings.yAxis.yTicks && (yAxis.showGrid ?? isPrimary),
      tickCount: settings.yAxis.yTicks ? 6 : 1,
      style: 'classic',
      locale: yAxis.locale ?? options.locale,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      ...(!settings.yAxis.yTicks ? { format: () => '' } : {}),
    })
  })
}

function getYAxisPosition(yAxis: ChartAxis, index: number): 'left' | 'right' {
  if (yAxis.position === 'left' || yAxis.position === 'right') {
    return yAxis.position
  }
  return index === 0 ? 'left' : 'right'
}

function createMarks({
  chartSeries,
  stores,
  resources,
  yScales,
  handles,
  thresholds,
  thresholdVisibility = {},
  verticalProfile = false,
  isBrush = false,
  xDomain = [],
}: CreateMarksOptions): { marks: PlotMark[]; ensembleMarks: EnsembleMark[] } {
  const marks: PlotMark[] = []
  const context: MarkContext = {
    chartSeries,
    stores,
    resources,
    yScales,
    handles,
    verticalProfile,
    stackedBarAxes: new Set<string>(),
    ensembleMarks: [],
    thresholds,
    thresholdVisibility,
    xDomain,
    isBrush,
  }

  for (const [seriesIndex, item] of chartSeries.entries()) {
    marks.push(...createMarksForItem(item, seriesIndex, context))
  }
  if (!isBrush) marks.push(...createThresholdMarks(context))

  return { marks, ensembleMarks: context.ensembleMarks }
}

function createMarksForItem(
  item: ChartSeries,
  seriesIndex: number,
  context: MarkContext,
): PlotMark[] {
  const { resources, yScales, handles, verticalProfile } = context
  if (item.visibleInPlot === false || item.type === 'dummy') return []
  const markId = `${seriesIndex}:${item.id}`
  const yScale = yScales[item.options.y.axisIndex]?.id ?? 'y0'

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
    const mark = createBarMark(item, markId, yScale, context)
    return mark ? [mark] : []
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

  const values = members.map(([, resource]) => {
    const byTime = new Map<number, number>()
    addDataToMap(byTime, resource.data ?? [])
    return byTime
  })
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
    label: item.name,
    legendGroup:
      item.visibleInLegend === false ? undefined : nonEmptyLabel(item.name),
    visible: true,
    renderer: 'svg',
    members: {
      stroke: styleValue(item, 'stroke'),
      width: styleNumber(item, 'stroke-width', 1),
      opacity: 1,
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
    label: item.visibleInLegend === false ? undefined : item.name,
    legendGroup:
      item.visibleInLegend === false ? undefined : nonEmptyLabel(item.name),
    visible: true,
    xValues: pairedData.x,
    yValues: pairedData.y,
    fill: styleValue(item, 'fill'),
  })
}

function createBarMark(
  item: ChartSeries,
  markId: string,
  yScale: string,
  context: MarkContext,
): BarMark | undefined {
  const { chartSeries, resources, yScales, handles, stackedBarAxes } = context
  if (stackedBarAxes.has(yScale)) return undefined
  const barSeries = chartSeries.filter(
    (candidate) =>
      candidate.type === 'bar' &&
      candidate.visibleInPlot !== false &&
      (yScales[candidate.options.y.axisIndex]?.id ?? 'y0') === yScale &&
      resources[candidate.dataResources[0]]?.data !== undefined,
  )
  if (barSeries.length > 1) {
    stackedBarAxes.add(yScale)
    return createStackedBarMark(barSeries, yScale, resources, yScales, handles)
  }
  const rows = getBarData(item, resources)
  if (!rows) return undefined
  const data = handles.use(`table:${markId}`, createBarStore, { rows })
  return handles.use(`mark:${markId}`, bar, data.store, {
    id: markId,
    x: 'x',
    y: 'y',
    scales: { x: 'x', y: yScale },
    renderer: 'svg',
    orientation: 'vertical',
    interval: { start: 'start', end: 'x' },
    groupPadding: 0.1,
    layerPadding: 0,
    visible: true,
    label: item.visibleInLegend === false ? '' : item.name,
    legendGroup:
      item.visibleInLegend === false ? undefined : nonEmptyLabel(item.name),
    fill: styleValue(item, 'fill'),
    opacity: 1,
    stroke: styleValue(item, 'stroke'),
    strokeWidth: styleNumber(item, 'stroke-width', 1),
  })
}

function createStackedBarMark(
  barSeries: ChartSeries[],
  yScale: string,
  resources: Record<string, Series>,
  yScales: YScale[],
  handles: HandleCache,
): BarMark {
  const stackId = `stack:${yScale}:${barSeries.map((series) => series.id).join(':')}`
  const rows = getStackedBarData(barSeries, resources)
  const data = handles.use(`table:${stackId}`, createBarStore, { rows })
  return handles.use(`mark:${stackId}`, bar, data.store, {
    id: `${yScales.find(({ id }) => id === yScale)?.axis.label || 'Stacked bars'} (${yScale})`,
    x: 'x',
    scales: { x: 'x', y: yScale },
    renderer: 'svg',
    orientation: 'vertical',
    interval: { start: 'start', end: 'x' },
    layout: 'stacked',
    layers: barSeries.map((series, index) => ({
      id: `${index}:${series.id}`,
      y: `y${index}`,
      label: series.visibleInLegend === false ? undefined : series.name,
      fill: styleValue(series, 'fill'),
      stroke: styleValue(series, 'stroke'),
      strokeWidth: styleNumber(series, 'stroke-width', 1),
    })),
    groupPadding: 0.1,
    layerPadding: 0,
    visible: true,
    label: '',
    opacity: 1,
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
    label: item.visibleInLegend === false ? '' : item.name,
    legendGroup:
      item.visibleInLegend === false ? undefined : nonEmptyLabel(item.name),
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

  const firstByTime = new Map<number, number>()
  const secondByTime = new Map<number, number>()
  addDataToMap(firstByTime, first)
  addDataToMap(secondByTime, second)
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
        : [low, high]
    }),
  }
}

function addDataToMap(map: Map<number, number>, data: SeriesData[]) {
  for (const event of data) {
    if (event.x === null) continue
    const time = event.x instanceof Date ? event.x.getTime() : event.x
    if (!Number.isFinite(time)) continue
    map.set(
      time,
      event.y === null || !Number.isFinite(event.y) || !isReliableData(event)
        ? Number.NaN
        : event.y,
    )
  }
}

function getBarData(item: ChartSeries, resources: Record<string, Series>) {
  const resource = resources[item.dataResources[0]]
  if (!resource?.data) return undefined
  const timedRows = resource.data.filter(
    (event) =>
      event.x !== null &&
      Number.isFinite(event.x instanceof Date ? event.x.getTime() : event.x),
  )
  const times = timedRows.map((event) =>
    event.x instanceof Date ? event.x.getTime() : event.x!,
  )
  const x: number[] = []
  const start: number[] = []
  const y: number[] = []
  for (const [index, event] of timedRows.entries()) {
    if (event.y === null || !Number.isFinite(event.y) || !isReliableData(event))
      continue
    x.push(times[index])
    // FEWS bars represent the interval ending at the sample timestamp.
    start.push(times[index - 1] ?? times[index])
    y.push(event.y)
  }
  return { x, start, y }
}

function getStackedBarData(
  items: ChartSeries[],
  resources: Record<string, Series>,
): TableInput {
  const values = items.map((item) => {
    const byTime = new Map<number, number>()
    addDataToMap(byTime, resources[item.dataResources[0]].data ?? [])
    return byTime
  })
  const x = [...new Set(values.flatMap((byTime) => [...byTime.keys()]))].sort(
    (a, b) => a - b,
  )
  const rows: Record<string, number[]> = {
    x,
    start: x.map((time, index) => x[index - 1] ?? time),
  }
  for (const [index, byTime] of values.entries()) {
    rows[`y${index}`] = x.map((time) => byTime.get(time) ?? Number.NaN)
  }
  return rows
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

function createBarStore({ rows }: { rows: TableInput }) {
  const store = createTable(rows, { x: 'x' })
  let currentRows = rows
  return {
    store,
    update({ rows }: { rows?: TableInput }) {
      if (rows) {
        // handleCache patches only changed columns; replace needs all columns.
        currentRows = { ...currentRows, ...rows }
        store.replace(currentRows)
      }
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

function nonEmptyLabel(label: string) {
  return label.trim() ? label : undefined
}
