import { defineComponent, h, ref } from 'vue'
import UiSelect, { type UiSelectItem } from './UiSelect.vue'
import { frame, type FrameProps } from '../storyFrame'

const items: UiSelectItem[] = [
  { value: 'waterlevel', label: 'Water level' },
  { value: 'discharge', label: 'Discharge' },
  { value: 'precipitation', label: 'Precipitation' },
  { value: 'temperature', label: 'Temperature', disabled: true },
  { value: 'wind', label: 'Wind speed' },
]

export const Default = defineComponent({
  props: {
    theme: { type: String, default: 'light' },
    density: { type: String, default: 'compact' },
  },
  setup(props) {
    const value = ref<string | null>(null)
    return () =>
      frame(props as FrameProps, () => [
        h(UiSelect, {
          items,
          label: 'Parameter',
          placeholder: 'Choose a parameter',
          modelValue: value.value,
          'onUpdate:modelValue': (v: string | null) => (value.value = v),
        }),
        h('output', { 'data-testid': 'value' }, value.value ?? ''),
      ])
  },
})
