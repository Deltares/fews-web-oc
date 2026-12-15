import { createAgent } from '@ui-sdk/vue/agent'
import { defineComponent, h, ref } from 'vue'
import UiButton from '../button/UiButton.vue'
import { frame, type FrameProps } from '../storyFrame'
import UiAutocomplete from './UiAutocomplete.vue'
import UiSelect, { type UiSelectItem, type UiSelectValue } from './UiSelect.vue'

const items: UiSelectItem[] = [
  { value: 'waterlevel', label: 'Water level' },
  { value: 'discharge', label: 'Discharge' },
  { value: 'precipitation', label: 'Precipitation' },
  { value: 'temperature', label: 'Temperature', disabled: true },
  { value: 'wind', label: 'Wind speed' },
]

const manyItems: UiSelectItem[] = Array.from({ length: 500 }, (_, i) => ({
  value: `station-${i + 1}`,
  label: `Station ${String(i + 1).padStart(3, '0')}`,
}))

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
          'onUpdate:modelValue': (v) =>
            (value.value = Array.isArray(v) ? (v[0] ?? null) : v),
        }),
        h('output', { 'data-testid': 'value' }, value.value ?? ''),
      ])
  },
})

export const MultiAndSearch = defineComponent({
  props: {
    theme: { type: String, default: 'light' },
    density: { type: String, default: 'compact' },
  },
  setup(props) {
    const selected = ref<UiSelectValue>(['waterlevel'])
    return () =>
      frame(props as FrameProps, () => [
        h(UiSelect, {
          items,
          label: 'Parameters',
          placeholder: 'Choose parameters',
          multiple: true,
          chips: true,
          clearable: true,
          searchable: true,
          searchPlaceholder: 'Filter parameters...',
          clearLabel: 'Clear parameters',
          modelValue: selected.value,
          'onUpdate:modelValue': (v: UiSelectValue) => (selected.value = v),
        }),
        h(
          'output',
          { 'data-testid': 'value' },
          Array.isArray(selected.value)
            ? selected.value.join(',')
            : (selected.value ?? ''),
        ),
      ])
  },
})

export const Virtualized = defineComponent({
  props: {
    theme: { type: String, default: 'light' },
    density: { type: String, default: 'compact' },
  },
  setup(props) {
    const selected = ref<UiSelectValue>(null)
    return () =>
      frame(props as FrameProps, () => [
        h(UiSelect, {
          items: manyItems,
          label: 'Station',
          placeholder: 'Pick from 500 stations',
          virtualized: true,
          searchable: true,
          clearable: true,
          modelValue: selected.value,
          'onUpdate:modelValue': (v: UiSelectValue) => (selected.value = v),
        }),
        h(
          'output',
          { 'data-testid': 'value' },
          Array.isArray(selected.value)
            ? selected.value.join(',')
            : (selected.value ?? ''),
        ),
      ])
  },
})

export const Autocomplete = defineComponent({
  props: {
    theme: { type: String, default: 'light' },
    density: { type: String, default: 'compact' },
  },
  setup(props) {
    const single = ref<UiSelectValue>(null)
    const multi = ref<UiSelectValue>(['discharge'])
    const agent = createAgent()
    const agentResult = ref('')
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: grid; gap: 16px; max-width: 340px;' }, [
          h(UiAutocomplete, {
            items,
            label: 'Primary parameter',
            placeholder: 'Type to search...',
            clearable: true,
            clearLabel: 'Clear primary parameter',
            modelValue: single.value,
            'onUpdate:modelValue': (v: UiSelectValue) => (single.value = v),
          }),
          h(
            'output',
            { 'data-testid': 'single-value' },
            Array.isArray(single.value)
              ? single.value.join(',')
              : (single.value ?? ''),
          ),

          h(UiAutocomplete, {
            items,
            label: 'Additional parameters',
            placeholder: 'Add parameters...',
            multiple: true,
            chips: true,
            clearable: true,
            clearLabel: 'Clear additional parameters',
            modelValue: multi.value,
            'onUpdate:modelValue': (v: UiSelectValue) => (multi.value = v),
          }),
          h(
            'output',
            { 'data-testid': 'multi-value' },
            Array.isArray(multi.value)
              ? multi.value.join(',')
              : (multi.value ?? ''),
          ),

          h(
            UiButton,
            {
              onClick: async () => {
                const result = await agent.act({
                  steps: [
                    {
                      ref: 'Primary parameter',
                      action: 'setValue',
                      args: ['wind'],
                    },
                  ],
                })
                agentResult.value = result.ok
                  ? 'ok'
                  : (result.error?.message ?? 'failed')
              },
            },
            () => 'Select as agent',
          ),
          h('output', { 'data-testid': 'agent-result' }, agentResult.value),
        ]),
      ])
  },
})

export const AutocompleteVirtualized = defineComponent({
  props: {
    theme: { type: String, default: 'light' },
    density: { type: String, default: 'compact' },
  },
  setup(props) {
    const selected = ref<UiSelectValue>(null)
    return () =>
      frame(props as FrameProps, () => [
        h(UiAutocomplete, {
          items: manyItems,
          label: 'Station search',
          placeholder: 'Search 500 stations...',
          virtualized: true,
          clearable: true,
          modelValue: selected.value,
          'onUpdate:modelValue': (v: UiSelectValue) => (selected.value = v),
        }),
        h(
          'output',
          { 'data-testid': 'value' },
          Array.isArray(selected.value)
            ? selected.value.join(',')
            : (selected.value ?? ''),
        ),
      ])
  },
})
