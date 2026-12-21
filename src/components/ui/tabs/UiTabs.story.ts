import { defineComponent, h, ref } from 'vue'
import { UiTab, UiTabPanel, UiTabs, UiWindow, UiWindowItem } from './index'
import UiToggleGroup from '../button/UiToggleGroup.vue'
import UiToggle from '../button/UiToggle.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

const items = [
  { value: 'functions', label: 'Functions', icon: 'mdi-function' },
  { value: 'workflows', label: 'Workflows', icon: 'mdi-cog-play' },
  { value: 'archive', label: 'Archive', icon: 'mdi-archive', disabled: true },
]

/** Tabs from `items`, with a panel for each */
export const Tabs = defineComponent({
  props: {
    ...frameProps,
    stacked: { type: Boolean, default: false },
    align: { type: String, default: 'start' },
  },
  setup(props) {
    const value = ref<string | null>('functions')
    return () =>
      frame(props as FrameProps, () => [
        h(
          UiTabs,
          {
            modelValue: value.value,
            'onUpdate:modelValue': (next: string | null) =>
              (value.value = next),
            label: 'Analysis',
            items,
            stacked: props.stacked,
            align: props.align as 'start',
            style: 'max-width: 480px',
          },
          () => [
            h(UiTabPanel, { value: 'functions' }, () =>
              h('p', { style: 'margin: 8px' }, 'Functions panel'),
            ),
            h(UiTabPanel, { value: 'workflows', keepMounted: true }, () =>
              h('p', { style: 'margin: 8px' }, [
                'Workflows panel ',
                h('input', { 'aria-label': 'Draft', 'data-testid': 'draft' }),
              ]),
            ),
            h(UiTabPanel, { value: 'archive' }, () => 'Archive panel'),
          ],
        ),
        h('output', { 'data-testid': 'value' }, value.value ?? ''),
      ])
  },
})

/** Vertical tabs given as `UiTab`s, selected with Enter (manual) */
export const Vertical = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h(
          UiTabs,
          {
            label: 'Settings',
            orientation: 'vertical',
            activation: 'manual',
            'data-testid': 'tabs',
          },
          {
            tabs: () => [
              h(UiTab, { value: 'general', label: 'General' }),
              h(UiTab, { value: 'display', label: 'Display' }),
            ],
            default: () => [
              h(UiTabPanel, { value: 'general' }, () => 'General settings'),
              h(UiTabPanel, { value: 'display' }, () => 'Display settings'),
            ],
          },
        ),
      )
  },
})

/** Tabs and a window sharing one v-model that starts at null */
export const Shared = defineComponent({
  props: frameProps,
  setup(props) {
    const tab = ref<string | null>(null)
    return () =>
      frame(props as FrameProps, () => [
        h(
          UiTabs,
          {
            modelValue: tab.value,
            'onUpdate:modelValue': (next: string | null) => (tab.value = next),
            label: 'Views',
          },
          {
            tabs: () => [
              h(UiTab, { value: 'chart', label: 'Chart' }),
              h(UiTab, { value: 'table', label: 'Table' }),
            ],
          },
        ),
        h(UiWindow, { modelValue: tab.value, 'data-testid': 'window' }, () => [
          h(UiWindowItem, { value: 'chart' }, () => h('p', 'Chart view')),
          h(UiWindowItem, { value: 'table' }, () => h('p', 'Table view')),
        ]),
        h('output', { 'data-testid': 'value' }, tab.value ?? ''),
        h('button', { onClick: () => (tab.value = null) }, 'Reset'),
      ])
  },
})

/** A window switched by a toggle group, as v-window without tabs */
export const Window = defineComponent({
  props: frameProps,
  setup(props) {
    const view = ref<string | null>('chart')
    return () =>
      frame(props as FrameProps, () => [
        h(
          UiToggleGroup,
          {
            modelValue: view.value,
            'onUpdate:modelValue': (value: string | string[] | null) =>
              (view.value = value as string | null),
            mandatory: true,
            'aria-label': 'View',
          },
          () => [
            h(UiToggle, { value: 'chart' }, () => 'Chart'),
            h(UiToggle, { value: 'table' }, () => 'Table'),
          ],
        ),
        h(UiWindow, { modelValue: view.value, 'data-testid': 'window' }, () => [
          h(UiWindowItem, { value: 'chart' }, () => h('p', 'Chart view')),
          h(UiWindowItem, { value: 'table' }, () => h('p', 'Table view')),
        ]),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Tabs, Vertical, Window)
