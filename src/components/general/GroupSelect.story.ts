import { defineComponent, h, ref } from 'vue'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import GroupSelect from './GroupSelect.vue'

interface Series {
  id: string
  legend: string
  color: string
}

interface ChartSeries {
  chart: { id: string; title: string }
  series: Series
}

const water = { id: 'water', title: 'Water level' }
const flow = { id: 'flow', title: 'Discharge' }

// Objects as values, like the analysis functions use them
const items: ChartSeries[] = [
  { chart: water, series: { id: 'h1', legend: 'Observed', color: '#1e88e5' } },
  { chart: water, series: { id: 'h2', legend: 'Forecast', color: '#e53935' } },
  { chart: flow, series: { id: 'q1', legend: 'Observed', color: '#43a047' } },
]

const common = {
  items,
  getItemTitle: (item: ChartSeries) => item.series.legend,
  getItemColor: (item: ChartSeries) => item.series.color,
  getItemGroupTitle: (item: ChartSeries) => item.chart.title,
  groupBy: (item: ChartSeries) => item.chart.id,
  style: 'height: 240px',
}

export const Multiple = defineComponent({
  props: frameProps,
  setup(props) {
    const selected = ref<Series[]>([items[0].series])
    return () =>
      frame(props as FrameProps, () => [
        h(GroupSelect<ChartSeries, Series, true>, {
          ...common,
          label: 'Time series',
          multiple: true,
          getItemValue: (item: ChartSeries) => item.series,
          modelValue: selected.value,
          'onUpdate:modelValue': (value: Series[]) => (selected.value = value),
        }),
        h(
          'output',
          { 'data-testid': 'selected' },
          selected.value.map((series) => series.id).join(','),
        ),
      ])
  },
})

export const Single = defineComponent({
  props: frameProps,
  setup(props) {
    const selected = ref<string | undefined>()
    return () =>
      frame(props as FrameProps, () => [
        h(GroupSelect<ChartSeries, string, false>, {
          ...common,
          label: 'X axis',
          getItemValue: (item: ChartSeries) => item.series.id,
          modelValue: selected.value,
          'onUpdate:modelValue': (value: string | undefined) =>
            (selected.value = value),
        }),
        h('output', { 'data-testid': 'selected' }, selected.value ?? ''),
      ])
  },
})

export const Matrix = matrixOf(Multiple, Single)
