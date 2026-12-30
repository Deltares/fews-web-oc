import { defineComponent, h, ref } from 'vue'
import UiButton from './UiButton.vue'
import UiIconButton from './UiIconButton.vue'
import UiButtonGroup from './UiButtonGroup.vue'
import UiToggleGroup from './UiToggleGroup.vue'
import UiToggle from './UiToggle.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'
import { UiTooltip } from '../tooltip'
import { row } from '../storyParts'
import { wrappingBarClasses } from './variants'
import type { ToggleValue } from './toggle'

export const Variants = defineComponent({
  props: frameProps,
  setup(props) {
    const clicks = ref(0)
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: flex; gap: 8px; align-items: center' }, [
          h(
            UiButton,
            { variant: 'filled', onClick: () => clicks.value++ },
            () => 'Filled',
          ),
          h(UiButton, { variant: 'tonal' }, () => 'Tonal'),
          h(UiButton, { variant: 'outlined' }, () => 'Outlined'),
          h(UiButton, { variant: 'text' }, () => 'Text'),
          h(UiButton, { variant: 'filled', disabled: true }, () => 'Disabled'),
        ]),
        h('output', { 'data-testid': 'clicks' }, String(clicks.value)),
      ])
  },
})

export const Pending = defineComponent({
  setup() {
    let resolve: () => void = () => {}
    const done = ref(false)
    // Stays pending until Finish is clicked
    const save = () =>
      new Promise<void>((r) => {
        resolve = () => {
          done.value = true
          r()
        }
      })
    return () =>
      frame({}, () => [
        h(UiButton, { variant: 'filled', onClick: save }, () => 'Save'),
        h(UiButton, { onClick: () => resolve() }, () => 'Finish'),
        h('output', { 'data-testid': 'done' }, String(done.value)),
      ])
  },
})

export const States = defineComponent({
  props: frameProps,
  setup(props) {
    const loading = ref(true)
    const variants = ['filled', 'tonal', 'outlined', 'text'] as const
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: grid; gap: 8px' }, [
          ...variants.map((variant) =>
            h('div', { style: row, 'data-testid': `row-${variant}` }, [
              h(UiButton, { variant, prependIcon: 'mdi-download' }, () =>
                variant === 'text' ? 'Download text' : `Download ${variant}`,
              ),
              h(
                UiButton,
                { variant, size: 'sm', appendIcon: 'mdi-chevron-down' },
                () => `Small ${variant}`,
              ),
              h(
                UiButton,
                { variant, loading: loading.value },
                () => `Loading ${variant}`,
              ),
              h(UiButton, { variant, active: true }, () => `Active ${variant}`),
              h(UiIconButton, {
                variant,
                icon: 'mdi-refresh',
                label: `Refresh ${variant}`,
              }),
              h(UiIconButton, {
                variant,
                size: 'sm',
                icon: 'mdi-close',
                label: `Close ${variant}`,
              }),
            ]),
          ),
          h(
            UiButton,
            {
              'data-testid': 'toggle-loading',
              onClick: () => (loading.value = !loading.value),
            },
            () => 'Toggle loading',
          ),
        ]),
      ])
  },
})

const units = [
  { value: 'metric', text: 'Metric units' },
  { value: 'imperial', text: 'Imperial units' },
  { value: 'both', text: 'Both units' },
]

function toggleWithTooltip({ value, text }: (typeof units)[number]) {
  return h(
    UiTooltip,
    { key: value, text, type: 'description', delay: 0 },
    {
      activator: ({ props }: { props: object }) =>
        h(UiToggle, { ...props, value }, () => value),
    },
  )
}

export const Groups = defineComponent({
  props: frameProps,
  setup(props) {
    const view = ref<string | null>('map')
    const formats = ref<string[]>(['bold'])
    const free = ref<string | null>(null)
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: grid; gap: 12px; justify-items: start' }, [
          h(UiButtonGroup, { 'aria-label': 'Zoom' }, () => [
            h(UiButton, null, () => 'Zoom in'),
            h(UiButton, null, () => 'Reset'),
            h(UiIconButton, { icon: 'mdi-magnify-minus', label: 'Zoom out' }),
          ]),
          h(
            UiToggleGroup,
            {
              'aria-label': 'View',
              mandatory: true,
              modelValue: view.value,
              'onUpdate:modelValue': (v: ToggleValue) =>
                (view.value = v as string | null),
            },
            () => [
              h(UiToggle, { value: 'map', icon: 'mdi-map' }, () => 'Map'),
              h(
                UiToggle,
                { value: 'chart', icon: 'mdi-chart-line' },
                () => 'Chart',
              ),
              h(UiToggle, { value: 'table', icon: 'mdi-table' }, () => 'Table'),
            ],
          ),
          h('output', { 'data-testid': 'view' }, String(view.value)),
          h(
            UiToggleGroup,
            {
              'aria-label': 'Format',
              multiple: true,
              size: 'sm',
              modelValue: formats.value,
              'onUpdate:modelValue': (v: ToggleValue) =>
                (formats.value = v as string[]),
            },
            () => [
              h(UiToggle, {
                value: 'bold',
                icon: 'mdi-format-bold',
                label: 'Bold',
              }),
              h(UiToggle, {
                value: 'italic',
                icon: 'mdi-format-italic',
                label: 'Italic',
              }),
              h(UiToggle, {
                value: 'underline',
                icon: 'mdi-format-underline',
                label: 'Underline',
              }),
            ],
          ),
          h('output', { 'data-testid': 'formats' }, formats.value.join(',')),
          h(
            UiToggleGroup,
            {
              'aria-label': 'Period',
              variant: 'text',
              modelValue: free.value,
              'onUpdate:modelValue': (v: ToggleValue) =>
                (free.value = v as string | null),
            },
            () => [
              h(UiToggle, { value: 'day' }, () => 'Day'),
              h(UiToggle, { value: 'week' }, () => 'Week'),
            ],
          ),
          h('output', { 'data-testid': 'period' }, String(free.value)),
          h(
            UiToggleGroup,
            { 'aria-label': 'Layers', orientation: 'vertical', multiple: true },
            () => [
              h(UiToggle, { value: 'rivers' }, () => 'Rivers'),
              h(UiToggle, { value: 'stations' }, () => 'Stations'),
              h(UiToggle, { value: 'radar' }, () => 'Radar'),
            ],
          ),
          // A tooltip adds hidden elements next to its toggle
          h(
            UiToggleGroup,
            { 'aria-label': 'Units', mandatory: true, modelValue: 'metric' },
            () => units.map(toggleWithTooltip),
          ),
        ]),
      ])
  },
})

/**
 * The size `bar`: as `sm` for a mouse, 44px high for touch. In the narrow bar,
 * which wraps, the icon buttons only get as wide as there is room.
 */
export const Bar = defineComponent({
  props: frameProps,
  setup(props) {
    const bar = (width: string, id: string) =>
      h(
        'div',
        {
          'data-testid': id,
          class: wrappingBarClasses,
          style: `display: flex; flex-wrap: wrap; align-items: center; gap: 8px; width: ${width}; margin-bottom: 8px; background: var(--ui-surface-light)`,
        },
        [
          h(UiButton, { size: 'bar', variant: 'filled' }, () => 'Send'),
          h(UiIconButton, {
            size: 'bar',
            icon: 'mdi-refresh',
            label: `Refresh ${id}`,
          }),
          h(UiIconButton, {
            size: 'bar',
            icon: 'mdi-close',
            label: `Close ${id}`,
          }),
        ],
      )
    return () =>
      frame(props as FrameProps, () => [
        bar('300px', 'wide'),
        bar('144px', 'narrow'),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Variants, States, Groups, Bar)
