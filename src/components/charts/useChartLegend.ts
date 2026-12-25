import type { ChartMargin } from '@/lib/charts/types/TimeSeriesChartProps'
import type { Tag } from '@/lib/charts/tags'
import { onClickOutside, useElementSize, useToggle } from '@vueuse/core'
import { computed, useTemplateRef, watch } from 'vue'
import type { ChartsSettings } from '@/lib/topology/componentSettings'

export interface ChartLegendProps {
  tags: Tag[]
  margin: ChartMargin
  settings:
    | ChartsSettings['timeSeriesChart']['legend']
    | ChartsSettings['verticalProfileChart']['legend']
}

/** The configured number of lines of a legend with `count` entries */
export function getNumberOfLines(
  count: number,
  { minNumberOfLines, maxNumberOfLines }: ChartLegendProps['settings'],
): number {
  const min = minNumberOfLines === 'All' ? count : Number(minNumberOfLines)
  const max =
    maxNumberOfLines === 'All' ? Math.max(count, min) : Number(maxNumberOfLines)
  return count >= max ? max : min
}

export function useChartLegend(props: ChartLegendProps, chipHeight: number) {
  const numberOfLines = computed(() =>
    getNumberOfLines(props.tags.length, props.settings),
  )
  const height = computed(() => numberOfLines.value * chipHeight)
  const controls = useTemplateRef<HTMLElement>('controls')
  onClickOutside(controls, onOutsideClick)
  const chartLegend = useTemplateRef<HTMLElement>('chartLegend')
  const chartLegendContainer = useTemplateRef<HTMLElement>(
    'chartLegendContainer',
  )
  const { height: legendHeight } = useElementSize(chartLegend)
  const requiresExpand = computed(
    () => height.value && legendHeight.value > height.value,
  )

  watch(requiresExpand, () => {
    if (!requiresExpand.value) {
      toggleExpand(false)
    }
  })

  const [expanded, toggleExpand] = useToggle(false)

  function onOutsideClick() {
    if (expanded.value) {
      onToggleExpand()
    }
  }

  function onToggleExpand() {
    toggleExpand()
    if (chartLegendContainer.value) {
      chartLegendContainer.value.scrollTop = 0
    }
  }
  return {
    controls,
    numberOfLines,
    height,
    legendHeight,
    requiresExpand,
    expanded,
    onToggleExpand,
  }
}
