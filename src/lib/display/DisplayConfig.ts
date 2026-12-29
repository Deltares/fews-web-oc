import { ChartConfig } from '../charts/types/ChartConfig.js'
import {
  ActionPeriod,
  ActionRequest,
  FilterActionsFilter,
  TopologyActionFilter,
} from '@deltares/fews-pi-requests'

/** The request for the displays of a node, or of the locations of a filter */
export type DisplayFilter = TopologyActionFilter | FilterActionsFilter

export enum DisplayType {
  TimeSeriesChart = 'timeSeriesChart',
  TimeSeriesTable = 'timeSeriesTable',
  ElevationChart = 'elevationChart',
  Information = 'information',
  DynamicReport = 'dynamicReport',
  Unknown = '',
}

export interface DisplayConfig {
  id: string
  nodeId: string | undefined
  plotId: string | undefined
  index: number | undefined
  title: string
  forecastLegend: string | undefined
  /** Task runs of the actions response the display came with */
  taskRunIds?: string[]
  class: string
  requests: ActionRequest[]
  period: ActionPeriod | undefined
  subplots: ChartConfig[]
  /** What the display was asked with, to ask it for another run too */
  filter?: DisplayFilter
  /** The picked runs that it was asked with */
  pickedTaskRunIds?: string[]
}
