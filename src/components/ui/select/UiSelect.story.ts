import { createAgent } from '@ui-sdk/vue/agent'
import { defineComponent, h, ref } from 'vue'
import UiButton from '../button/UiButton.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'
import UiFilterSelect from './UiFilterSelect.vue'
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
  props: frameProps,
  setup(props) {
    const value = ref<string | null>(null)
    return () =>
      frame(props as FrameProps, () => [
        h(UiSelect, {
          items,
          label: 'Parameter',
          style: 'max-width: 340px',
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
  props: frameProps,
  setup(props) {
    const selected = ref<UiSelectValue>(['waterlevel'])
    return () =>
      frame(props as FrameProps, () => [
        h(UiSelect, {
          items,
          label: 'Parameters',
          style: 'max-width: 340px',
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
  props: frameProps,
  setup(props) {
    const selected = ref<UiSelectValue>(null)
    return () =>
      frame(props as FrameProps, () => [
        h(UiSelect, {
          items: manyItems,
          label: 'Station',
          style: 'max-width: 340px',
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
  props: frameProps,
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

          h('div', { style: 'display: flex; gap: 8px;' }, [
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
          ]),
          h('output', { 'data-testid': 'agent-result' }, agentResult.value),
        ]),
      ])
  },
})

export const AutocompleteVirtualized = defineComponent({
  props: frameProps,
  setup(props) {
    const selected = ref<UiSelectValue>(null)
    return () =>
      frame(props as FrameProps, () => [
        h(UiAutocomplete, {
          items: manyItems,
          label: 'Station search',
          style: 'max-width: 340px',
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

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Default, MultiAndSearch, Autocomplete)

export const SearchableFilter = defineComponent({
  setup() {
    const selected = ref<string[]>([])
    const options = items
      .filter((item) => !item.disabled)
      .map((item) => ({
        id: item.value,
        title: item.label,
        value: item.value,
        isPreferred: item.value === 'wind',
      }))
    return () =>
      h('div', [
        h(UiFilterSelect<string>, {
          label: 'Parameters',
          items: options,
          searchable: true,
          sortItems: true,
          modelValue: selected.value,
          'onUpdate:modelValue': (value: string[]) => (selected.value = value),
        }),
        h('output', selected.value.join(', ')),
      ])
  },
})

/** The preferred width in a row, and shrinking in a narrow container */
export const Widths = defineComponent({
  setup() {
    const select = (label: string) =>
      h(UiSelect, {
        ariaLabel: label,
        items: [{ value: 'a', label: 'A' }],
        modelValue: 'a',
      })
    return () =>
      h('div', [
        h('div', { style: 'display: flex' }, [select('In a row')]),
        h('div', { style: 'width: 100px' }, [select('Narrow')]),
        h('div', { style: 'display: flex; width: 100px' }, [
          select('In a narrow row'),
        ]),
      ])
  },
})
