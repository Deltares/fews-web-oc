import { defineComponent, h, ref } from 'vue'
import UiChip from './UiChip.vue'
import UiChipGroup from './UiChipGroup.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'
import { row } from '../storyParts'
import type { ToggleValue } from '../button/toggle'

const colors = ['neutral', 'primary', 'error', 'warning', 'success'] as const
const variants = ['tonal', 'filled', 'outlined', 'text'] as const

const variantRow = (variant: (typeof variants)[number]) =>
  h(
    'div',
    { style: row, 'data-testid': `row-${variant}` },
    colors.map((color) => h(UiChip, { variant, color }, () => `${color}`)),
  )

export const Chips = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: grid; gap: 8px' }, [
          ...variants.map(variantRow),
          h('div', { style: row }, [
            h(
              UiChip,
              { color: '#e91e63', 'data-testid': 'custom' },
              () => 'Custom',
            ),
            h(
              UiChip,
              { color: '#e91e63', variant: 'filled' },
              () => 'Custom filled',
            ),
            h(
              UiChip,
              { prependIcon: 'mdi-map-marker', 'data-testid': 'icon' },
              () => 'Location',
            ),
            h(
              UiChip,
              { square: true, 'data-testid': 'square' },
              () => 'Square',
            ),
            h(UiChip, { disabled: true }, () => 'Disabled'),
          ]),
        ]),
      ])
  },
})

export const Group = defineComponent({
  props: frameProps,
  setup(props) {
    const one = ref<string | null>('day')
    const many = ref<string[]>(['rain'])
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: grid; gap: 12px' }, [
          h(
            UiChipGroup,
            {
              'aria-label': 'Period',
              mandatory: true,
              modelValue: one.value,
              'onUpdate:modelValue': (v: ToggleValue) =>
                (one.value = v as string | null),
            },
            () => [
              h(UiChip, { value: 'day' }, () => 'Day'),
              h(UiChip, { value: 'week' }, () => 'Week'),
              h(UiChip, { value: 'month', color: 'primary' }, () => 'Month'),
            ],
          ),
          h('output', { 'data-testid': 'one' }, String(one.value)),
          h(
            UiChipGroup,
            {
              'aria-label': 'Parameters',
              multiple: true,
              column: true,
              modelValue: many.value,
              'onUpdate:modelValue': (v: ToggleValue) =>
                (many.value = v as string[]),
            },
            () => [
              h(UiChip, { value: 'rain', variant: 'outlined' }, () => 'Rain'),
              h(UiChip, { value: 'wind', variant: 'outlined' }, () => 'Wind'),
              h(
                UiChip,
                { value: 'level', variant: 'outlined', disabled: true },
                () => 'Water level',
              ),
            ],
          ),
          h('output', { 'data-testid': 'many' }, many.value.join(',')),
        ]),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Chips, Group)
