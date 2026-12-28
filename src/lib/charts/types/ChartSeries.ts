import * as CSS from 'csstype'
import type { ChartMarker } from './ChartMarker'
import { ChartSeriesOptions } from './ChartSeriesOptions'
import { TimeSeriesDisplaySubplotItem } from '@deltares/fews-pi-requests'
import { ThresholdLine } from './ThresholdLine'

type ChartSeriesType =
  | TimeSeriesDisplaySubplotItem['type']
  | 'rule'
  | 'bar'
  | 'marker'
  | 'dummy'

type SubplotItem = Pick<
  TimeSeriesDisplaySubplotItem,
  | 'classBreaks'
  | 'barMargin'
  | 'visibleInLegend'
  | 'visibleInPlot'
  | 'visibleInTable'
  | 'plotWeight'
>

export interface ChartSeries extends SubplotItem {
  id: string
  dataResources: string[]
  name: string
  label?: string
  marker?: ChartMarker
  markerStyle?: CSS.SvgPropertiesHyphen
  type: ChartSeriesType
  options: ChartSeriesOptions
  unit: string
  style: CSS.SvgPropertiesHyphen
  editable?: boolean
  locationId?: string
  /** The task run the series is of, when the display configuration gives it */
  taskRunId?: string
  /** Added to compare another series with, so not a series of the display */
  isPreviousRun?: boolean
  /** The id of the series that this one is the previous run of */
  previousRunOf?: string
  thresholds?: ThresholdLine[]
  /** Only for v5: v4 uses the axis of the series */
  thresholdAxis?: TimeSeriesDisplaySubplotItem['thresholdAxis']
  thresholdAxisScaling?: TimeSeriesDisplaySubplotItem['thresholdAxisScaling']
}
