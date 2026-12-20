import { defineComponent, h, ref } from 'vue'
import {
  UiList,
  UiListGroup,
  UiListItem,
  UiListSubheader,
  UiListbox,
  type UiListboxEntry,
  type UiListboxOption,
  type UiSelection,
} from './index'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

const box = 'width: 320px; border: 1px solid var(--ui-border)'

export const Static = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h(UiList, { style: box }, () => [
          h(UiListSubheader, { title: 'Locations' }),
          h(UiListItem, {
            title: 'Lobith',
            subtitle: 'Rhine',
            prependIcon: 'mdi-map-marker',
          }),
          h(UiListItem, {
            title: 'Borgharen',
            subtitle: 'Meuse',
            prependIcon: 'mdi-map-marker',
          }),
          h(UiListItem, {
            title: 'Olst',
            subtitle: 'IJssel',
            prependIcon: 'mdi-map-marker',
            disabled: true,
          }),
        ]),
      )
  },
})

export const Nav = defineComponent({
  props: frameProps,
  setup(props) {
    const clicked = ref('')
    const click = (name: string) => () => (clicked.value = name)
    const open = ref(false)
    return () =>
      frame(props as FrameProps, () => [
        h(UiList, { nav: true, style: box, 'aria-label': 'Main' }, () => [
          h(UiListItem, {
            title: 'Home',
            to: '/',
            prependIcon: 'mdi-home',
          }),
          h(UiListItem, {
            title: 'Documentation',
            href: 'https://example.com/docs',
            prependIcon: 'mdi-book-open-variant',
            appendIcon: 'mdi-open-in-new',
          }),
          h(
            UiListGroup,
            {
              title: 'Displays',
              prependIcon: 'mdi-chart-line',
              open: open.value,
              'onUpdate:open': (value: boolean) => (open.value = value),
            },
            () => [
              h(UiListItem, {
                title: 'Rhine',
                onClick: click('Rhine'),
              }),
              h(UiListItem, {
                title: 'Meuse',
                onClick: click('Meuse'),
              }),
            ],
          ),
          h(UiListItem, {
            title: 'Refresh',
            prependIcon: 'mdi-refresh',
            onClick: () => (clicked.value = 'Refresh'),
          }),
          h(UiListItem, {
            title: 'Settings',
            prependIcon: 'mdi-cog',
            disabled: true,
            onClick: () => (clicked.value = 'Settings'),
          }),
        ]),
        h('output', { 'data-testid': 'clicked' }, clicked.value),
      ])
  },
})

const parameters: UiListboxOption[] = [
  { value: 'waterlevel', label: 'Water level', icon: 'mdi-waves' },
  { value: 'discharge', label: 'Discharge', icon: 'mdi-water' },
  {
    value: 'precipitation',
    label: 'Precipitation',
    icon: 'mdi-weather-rainy',
  },
  { value: 'temperature', label: 'Temperature', disabled: true },
]

export const Listbox = defineComponent({
  props: frameProps,
  setup(props) {
    const value = ref<string | null>('discharge')
    return () =>
      frame(props as FrameProps, () => [
        h(UiListbox, {
          items: parameters,
          modelValue: value.value,
          'onUpdate:modelValue': (v: UiSelection) =>
            (value.value = v as string | null),
          'aria-label': 'Parameter',
          style: box,
        }),
        h('output', { 'data-testid': 'value' }, String(value.value)),
      ])
  },
})

const grouped: UiListboxEntry[] = [
  {
    type: 'group',
    label: 'Observed',
    items: [
      { value: 'h.obs', label: 'Water level' },
      { value: 'q.obs', label: 'Discharge' },
    ],
  },
  { type: 'separator' },
  {
    type: 'group',
    label: 'Forecast',
    items: [
      { value: 'h.fc', label: 'Water level', subtitle: 'Sobek' },
      { value: 'q.fc', label: 'Discharge', subtitle: 'Sobek' },
    ],
  },
]

export const Multiple = defineComponent({
  props: frameProps,
  setup(props) {
    const value = ref<string[]>(['q.obs'])
    return () =>
      frame(props as FrameProps, () => [
        h(UiListbox, {
          items: grouped,
          multiple: true,
          modelValue: value.value,
          'onUpdate:modelValue': (v: UiSelection) =>
            (value.value = v as string[]),
          'aria-label': 'Time series',
          style: box,
        }),
        h('output', { 'data-testid': 'value' }, value.value.join(',')),
      ])
  },
})

const many: UiListboxOption[] = Array.from({ length: 10_000 }, (_, i) => ({
  value: `loc${i}`,
  label: `Location ${i}`,
}))

export const VirtualListbox = defineComponent({
  props: frameProps,
  setup(props) {
    const value = ref<string | null>(null)
    const items = ref(many)
    return () =>
      frame(props as FrameProps, () => [
        h(
          'button',
          { onClick: () => (items.value = many.slice(0, 2)) },
          'Filter',
        ),
        h(UiListbox, {
          items: items.value,
          virtual: true,
          height: 240,
          modelValue: value.value,
          'onUpdate:modelValue': (v: UiSelection) =>
            (value.value = v as string | null),
          'aria-label': 'Location',
          style: box,
        }),
        h('output', { 'data-testid': 'value' }, String(value.value)),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Static, Nav, Listbox, Multiple)
