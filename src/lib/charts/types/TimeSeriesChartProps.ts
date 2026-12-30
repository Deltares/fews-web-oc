import type { Series } from '@/lib/timeseries/timeSeries'
import type { ChartsSettings } from '@/lib/topology/componentSettings'
import type {
  AlignGroup,
  ScaleHandle,
  SharedClock,
  SharedPointer,
  SharedSelection,
} from '@deltares/fews-web-oc-charts'
import type { ChartConfig } from './ChartConfig'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import type { ChartImage } from '@/services/useChartImage'

export type ChartEngine = 'v4' | 'v5'
export type ChartWheelMode = 'x' | 'y' | 'xy' | 'none'

export interface V5ChartGroup {
  timeScale: ScaleHandle<'time'>
  brushTimeScale: ScaleHandle<'time'>
  elevationScale: ScaleHandle<'linear'>
  pointer: SharedPointer
  elevationPointer: SharedPointer
  align: AlignGroup
  selection: SharedSelection
  clock: SharedClock
  /** The scales that a finger has zoomed or moved, until that is reset */
  touchedScales: Set<ScaleHandle>
  timeScaleInitialized: boolean
  brushTimeScaleInitialized: boolean
  elevationScaleInitialized: boolean
}

export interface ChartGroup {
  readonly id: symbol
  v5?: V5ChartGroup
}

export interface ChartMargin {
  top?: number
  right?: number
  bottom?: number
  left?: number
}

/** T0 of a run, marked in the chart */
export interface ChartRunMark {
  id: string
  time: Date
  label: string
  /** The number of the run in the label, when it has one */
  index?: number
}

export interface TimeSeriesChartProps {
  config: ChartConfig
  series: Record<string, Series>
  highlightTime?: Date
  verticalProfile?: boolean
  forecastLegend?: string
  /** Not in vertical profiles; the v4 chart does not draw them */
  runMarks?: ChartRunMark[]
  group?: ChartGroup
  settings:
    | ChartsSettings['timeSeriesChart']
    | ChartsSettings['verticalProfileChart']
  maximized?: boolean
  /** Whether there are other charts to hide, for the button that does that */
  canMaximize?: boolean
  /**
   * How the requests of `series` are doing. Without it the chart does not say
   * that it has no values or that loading failed. Only the v5 chart uses it.
   */
  loadStatus?: SeriesLoadStatus
  /** Title above a message that takes the place of the plot */
  stateTitle?: string
  /** A message of the owner of the chart that takes the place of the plot */
  notice?: ChartNotice
  /** Whether the values of this chart can be shown in a table */
  canShowTable?: boolean
  /**
   * Whether the chart has its own buttons to copy or save it as an image.
   * Only the v5 chart does.
   */
  imageActions?: boolean
  /** Title of an image of the chart, e.g. that of the display */
  imageTitle?: string
  /** The runs of the display, named in an image of the chart */
  imageRuns?: DisplayRun[]
}

export interface ChartNotice {
  type: 'info' | 'error'
  text: string
  /** More about the reason, shown as a tooltip */
  detail?: string
  /** Loads again after a failure; a button is shown for it */
  retry?: () => void
  /** Whether it is loading again */
  loading?: boolean
}

export interface TimeSeriesChartLegendEntry {
  selector: string
  label: string
}

export interface TimeSeriesChartExportOptions {
  legend: TimeSeriesChartLegendEntry[]
  container: HTMLElement
}

export interface TimeSeriesChartExpose {
  getSvgElement(): SVGSVGElement | null
  /** The legend of an image of the v4 chart */
  exportImage?(options: TimeSeriesChartExportOptions): SVGSVGElement | undefined
  /** Copy and save of the v5 chart as an image */
  getImage?(): ChartImage | undefined
}
