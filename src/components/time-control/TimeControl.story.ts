import { defineComponent, h, ref } from 'vue'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import type { Interval, LabeledIntervalItem } from '@/lib/TimeControl/interval'
import IntervalSelector from './IntervalSelector.vue'
import TimeControlMenu from './TimeControlMenu.vue'

const presets = [
  { label: 'Last day', start: { days: -1 }, end: { hours: 0 } },
  { label: 'Last week', start: { days: -7 }, end: { hours: 0 } },
] satisfies LabeledIntervalItem[]

function intervalName(interval: Interval): string {
  if (typeof interval === 'string') return interval
  return (interval as { label?: string }).label ?? 'preset'
}

export const Selector = defineComponent({
  props: frameProps,
  setup(props) {
    const interval = ref<Interval>('default')
    const selections = ref(0)
    return () =>
      frame(props as FrameProps, () => [
        h(IntervalSelector, {
          items: presets,
          modelValue: interval.value,
          'onUpdate:modelValue': (value: Interval) => (interval.value = value),
          onSelect: () => selections.value++,
          selectedDescription: 'The selected period',
          style: 'max-width: 280px',
        }),
        h(
          'output',
          { 'data-testid': 'interval' },
          intervalName(interval.value),
        ),
        h('output', { 'data-testid': 'selections' }, String(selections.value)),
      ])
  },
})

export const Menu = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: flex; justify-content: flex-end' }, [
          h(TimeControlMenu),
        ]),
      ])
  },
})

export const Matrix = matrixOf(Selector, Menu)
