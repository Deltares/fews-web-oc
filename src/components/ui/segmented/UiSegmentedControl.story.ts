import { defineComponent, h, ref } from 'vue'
import { UiSegmentedControl } from './index'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

export const Segmented = defineComponent({
  props: frameProps,
  setup(props) {
    const view = ref<string | null>('list')
    const panel = ref<string | null>('chart')
    const status = ref<string | null>('all')
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: grid; gap: 12px; justify-items: start' }, [
          h(UiSegmentedControl, {
            label: 'View',
            items: [
              { value: 'list', label: 'List' },
              { value: 'grid', label: 'Grid' },
              { value: 'board', label: 'Board', disabled: true },
            ],
            modelValue: view.value,
            'onUpdate:modelValue': (v: string | null) => (view.value = v),
          }),
          h('output', { 'data-testid': 'view' }, view.value ?? ''),
          h(UiSegmentedControl, {
            label: 'Status',
            items: [
              { value: 'all', label: 'All', count: 12 },
              { value: 'successful', label: 'Successful', count: 9 },
              { value: 'unsuccessful', label: 'Unsuccessful', count: 3 },
            ],
            modelValue: status.value,
            'onUpdate:modelValue': (v: string | null) => (status.value = v),
          }),
          h('output', { 'data-testid': 'status' }, status.value ?? ''),
          h(UiSegmentedControl, {
            label: 'Panel',
            items: [
              { value: 'chart', label: 'Chart', icon: 'mdi-chart-line' },
              { value: 'table', label: 'Table', icon: 'mdi-table' },
              {
                value: 'information',
                label: 'Information',
                icon: 'mdi-information-outline',
                disabled: true,
              },
            ],
            modelValue: panel.value,
            'onUpdate:modelValue': (v: string | null) => (panel.value = v),
          }),
          h('output', { 'data-testid': 'panel' }, panel.value ?? ''),
          h(UiSegmentedControl, {
            label: 'Disabled',
            disabled: true,
            items: [
              { value: 'on', label: 'On' },
              { value: 'off', label: 'Off' },
            ],
            modelValue: 'on',
          }),
        ]),
      ])
  },
})

/** The size `bar`: as `sm` for a mouse, 44px high for touch */
export const Bar = defineComponent({
  props: frameProps,
  setup(props) {
    const panel = ref<string | null>('chart')
    return () =>
      frame(props as FrameProps, () =>
        (['sm', 'bar'] as const).map((size) =>
          h('div', { style: 'margin-bottom: 8px' }, [
            h(UiSegmentedControl, {
              size,
              label: `Panel ${size}`,
              items: [
                { value: 'chart', label: 'Chart', icon: 'mdi-chart-line' },
                { value: 'table', label: 'Table', icon: 'mdi-table' },
              ],
              modelValue: panel.value,
              'onUpdate:modelValue': (v: string | null) => (panel.value = v),
            }),
          ]),
        ),
      )
  },
})

export const Matrix = matrixOf(Segmented, Bar)
