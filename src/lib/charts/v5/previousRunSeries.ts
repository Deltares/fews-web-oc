import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'

export interface PreviousRunSeries {
  /** The series in the chart that the previous run is of */
  item: ChartSeries
  /** The key of the loaded values */
  key: string
  taskRunId: string
  /** The names in the legend and the tooltip, both with their T0 */
  currentName: string
  previousName: string
}

const DASH = '5 4'
/** Longer than those of FEWS, for a chart that has a dashed series already */
const LONG_DASH = '12 4'
/** Unlike those of the picked runs, see `getRunPattern` */
const RUNS_DASH = '10 3 2 3 2 3'

export const isSolid = (dash: unknown) =>
  !dash || dash === 'none' || dash === '0'

/** Thinner and dashed, so it is another line without its color too */
function getStyle(
  { type, style }: ChartSeries,
  dash: string,
): ChartSeries['style'] {
  // The bars of another run have a look of their own already
  if (type === 'bar') return style
  const width = Number.parseFloat(String(style['stroke-width'] ?? '')) || 1
  return {
    ...style,
    'stroke-width': `${Math.max(1, Math.round((width * 20) / 3) / 10)}`,
    'stroke-dasharray': dash,
  }
}

/**
 * The chart with the previous run of one of its series after all others, so
 * those keep their place and with it what is hidden. The same chart when the
 * series is not in it.
 */
export function addPreviousRun(
  chart: ChartConfig,
  { item, key, taskRunId, currentName, previousName }: PreviousRunSeries,
): ChartConfig {
  const source = chart.series.find(
    ({ id, name, dataResources }) =>
      id === item.id &&
      name === item.name &&
      dataResources.join() === item.dataResources.join(),
  )
  if (!source) return chart
  // Marks with one name are one entry of the legend, as a line with its points
  const isSame = (other: ChartSeries) =>
    other.name === source.name &&
    other.dataResources.join() === source.dataResources.join()
  const hasDashes = chart.series.some(
    ({ style }) => !isSolid(style['stroke-dasharray']),
  )
  let dash = hasDashes ? LONG_DASH : DASH
  if (source.runLabel) dash = RUNS_DASH
  return {
    ...chart,
    series: [
      ...chart.series.map((other) =>
        // With several runs in the display it has its T0 already
        isSame(other) && !other.runLabel
          ? { ...other, name: currentName }
          : other,
      ),
      {
        ...source,
        id: key,
        dataResources: [key],
        name: previousName,
        taskRunId,
        runLabel: undefined,
        runLine: undefined,
        style: getStyle(source, dash),
        marker: undefined,
        markerStyle: undefined,
        thresholds: undefined,
        visibleInLegend: true,
        visibleInTable: false,
        editable: false,
        isPreviousRun: true,
        previousRunOf: source.id,
      },
    ],
  }
}
