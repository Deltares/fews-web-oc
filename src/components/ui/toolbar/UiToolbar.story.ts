import { defineComponent, h, ref } from 'vue'
import {
  UiToolbar,
  UiToolbarButton,
  UiToolbarItems,
  UiToolbarSeparator,
} from './index'
import UiIconButton from '../button/UiIconButton.vue'
import UiToggleGroup from '../button/UiToggleGroup.vue'
import UiToggle from '../button/UiToggle.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

/** The colours of a toolbar, with a title and buttons */
export const Toolbars = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h('div', { style: 'display: grid; gap: 16px' }, [
          ...(['surface-light', 'surface', 'transparent'] as const).map(
            (color) =>
              h(
                UiToolbar,
                {
                  title: `Toolbar ${color}`,
                  color,
                  border: color !== 'surface-light',
                  'data-testid': `toolbar-${color}`,
                },
                {
                  prepend: () =>
                    h(UiIconButton, { icon: 'mdi-menu', label: 'Menu' }),
                  append: () =>
                    h(UiIconButton, {
                      icon: 'mdi-dots-vertical',
                      label: 'More',
                    }),
                },
              ),
          ),
        ]),
      )
  },
})

/** Toolbar items: one tab stop, arrow keys between the buttons */
export const Items = defineComponent({
  props: frameProps,
  setup(props) {
    const clicked = ref('')
    const view = ref<string | null>('chart')

    const renderToggleGroup = () =>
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
          h(UiToggle, {
            value: 'chart',
            icon: 'mdi-chart-line',
            label: 'Chart',
          }),
          h(UiToggle, {
            value: 'table',
            icon: 'mdi-table',
            label: 'Table',
          }),
        ],
      )

    const renderToolbarItems = () =>
      h(
        UiToolbarItems,
        { label: 'Display tools', 'data-testid': 'items' },
        () => [
          h(UiToolbarButton, {
            icon: 'mdi-download',
            label: 'Download',
            onClick: () => (clicked.value = 'download'),
          }),
          h(UiToolbarButton, {
            icon: 'mdi-printer',
            label: 'Print',
            disabled: true,
          }),
          h(UiToolbarSeparator),
          renderToggleGroup(),
          h(UiToolbarSeparator),
          h(UiToolbarButton, {
            prependIcon: 'mdi-refresh',
            label: 'Refresh',
            onClick: () => (clicked.value = 'refresh'),
          }),
        ],
      )

    const renderToolbar = () =>
      h(UiToolbar, { title: 'Display', 'data-testid': 'toolbar' }, () => [
        h('div', { class: 'tw:ms-auto' }),
        renderToolbarItems(),
      ])

    const renderContent = () => [
      renderToolbar(),
      h('output', { 'data-testid': 'clicked' }, clicked.value),
      h('output', { 'data-testid': 'view' }, view.value ?? ''),
    ]

    return () => frame(props as FrameProps, renderContent)
  },
})

/** A vertical column of tools beside a panel */
export const Vertical = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h(
          UiToolbarItems,
          { label: 'Tools', orientation: 'vertical', 'data-testid': 'items' },
          () => [
            h(UiToolbarButton, { icon: 'mdi-filter', label: 'Filter' }),
            h(UiToolbarButton, { icon: 'mdi-sort', label: 'Sort' }),
            h(UiToolbarSeparator),
            h(UiToolbarButton, { icon: 'mdi-cog', label: 'Settings' }),
          ],
        ),
      )
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Toolbars, Items, Vertical)
