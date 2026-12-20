import { defineComponent, h, ref } from 'vue'
import { UiTree, type UiTreeItem } from './index'
import type { UiSelection } from '../list/index'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

const box = 'width: 320px; border: 1px solid var(--ui-border)'

const topology: UiTreeItem[] = [
  {
    value: 'rhine',
    label: 'Rhine',
    icon: 'mdi-folder',
    children: [
      { value: 'lobith', label: 'Lobith', icon: 'mdi-map-marker' },
      { value: 'pannerden', label: 'Pannerden', icon: 'mdi-map-marker' },
      {
        value: 'ijssel',
        label: 'IJssel',
        icon: 'mdi-folder',
        children: [
          { value: 'olst', label: 'Olst', icon: 'mdi-map-marker' },
          { value: 'kampen', label: 'Kampen', icon: 'mdi-map-marker' },
        ],
      },
    ],
  },
  {
    value: 'meuse',
    label: 'Meuse',
    icon: 'mdi-folder',
    children: [
      { value: 'borgharen', label: 'Borgharen', icon: 'mdi-map-marker' },
      { value: 'venlo', label: 'Venlo', icon: 'mdi-map-marker' },
    ],
  },
  { value: 'archive', label: 'Archive', icon: 'mdi-archive', disabled: true },
]

export const Basic = defineComponent({
  props: frameProps,
  setup(props) {
    const value = ref<UiSelection>(null)
    const expanded = ref<string[]>(['rhine'])
    const action = ref('')
    return () =>
      frame(props as FrameProps, () => [
        h(UiTree, {
          items: topology,
          value: value.value,
          'onUpdate:value': (v: UiSelection) => (value.value = v),
          expanded: expanded.value,
          'onUpdate:expanded': (v: string[]) => (expanded.value = v),
          onAction: (v: string) => (action.value = v),
          'aria-label': 'Topology',
          style: box,
        }),
        h('output', { 'data-testid': 'value' }, String(value.value)),
        h('output', { 'data-testid': 'action' }, action.value),
      ])
  },
})

export const Checkable = defineComponent({
  props: frameProps,
  setup(props) {
    const checked = ref<string[]>(['olst'])
    return () =>
      frame(props as FrameProps, () => [
        h(UiTree, {
          items: topology,
          checkable: true,
          mode: 'none',
          expanded: ['rhine', 'ijssel'],
          checked: checked.value,
          'onUpdate:checked': (v: string[]) => (checked.value = v),
          'aria-label': 'Locations',
          style: box,
        }),
        h('output', { 'data-testid': 'checked' }, checked.value.join(',')),
      ])
  },
})

const links: UiTreeItem[] = [
  {
    value: 'displays',
    label: 'Displays',
    children: [
      { value: 'home', label: 'Home', to: '/', icon: 'mdi-home' },
      {
        value: 'docs',
        label: 'Documentation',
        href: 'https://example.com/docs',
        icon: 'mdi-book-open-variant',
      },
    ],
  },
]

export const Links = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h(UiTree, {
          items: links,
          current: 'home',
          'aria-label': 'Displays',
          style: box,
        }),
      )
  },
})

// The items load after `current` is known, like a topology fetched after the
// route
export const LateLinks = defineComponent({
  props: frameProps,
  setup(props) {
    const items = ref<UiTreeItem[]>([])
    return () =>
      frame(props as FrameProps, () => [
        h('button', { onClick: () => (items.value = links) }, 'Load'),
        h(UiTree, {
          items: items.value,
          current: 'home',
          'aria-label': 'Displays',
          style: box,
        }),
      ])
  },
})

const large: UiTreeItem[] = Array.from({ length: 100 }, (_, i) => ({
  value: `group${i}`,
  label: `Group ${i}`,
  icon: 'mdi-folder',
  children: Array.from({ length: 100 }, (_, j) => ({
    value: `group${i}.loc${j}`,
    label: `Location ${i}.${j}`,
  })),
}))

export const Virtual = defineComponent({
  props: frameProps,
  setup(props) {
    const value = ref<UiSelection>(null)
    return () =>
      frame(props as FrameProps, () => [
        h(UiTree, {
          items: large,
          virtual: true,
          height: 280,
          value: value.value,
          'onUpdate:value': (v: UiSelection) => (value.value = v),
          'aria-label': 'Locations',
          style: box,
        }),
        h('output', { 'data-testid': 'value' }, String(value.value)),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Basic, Checkable, Links)
