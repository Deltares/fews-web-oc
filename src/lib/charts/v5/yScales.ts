import type { ChartAxis } from '@/lib/charts/types/ChartAxis'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'

export type YScale = {
  id: string
  axis: ChartAxis
}

export function getYScales(axes: ChartAxis[] = []): YScale[] {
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

export function getYAxisPosition(
  yAxis: ChartAxis,
  index: number,
): 'left' | 'right' {
  if (yAxis.position === 'left' || yAxis.position === 'right') {
    return yAxis.position
  }
  return index === 0 ? 'left' : 'right'
}

export function getYScaleId(item: ChartSeries, yScales: YScale[]): string {
  return yScales[item.options.y.axisIndex]?.id ?? 'y0'
}
