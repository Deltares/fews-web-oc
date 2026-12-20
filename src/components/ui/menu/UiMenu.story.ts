import { defineComponent, h, ref } from 'vue'
import {
  UiMenu,
  UiMenuContent,
  UiMenuItem,
  UiMenuSeparator,
  UiMenuSub,
  UiMenuSubContent,
  UiMenuSubTrigger,
  UiMenuTrigger,
  UiNestedMenu,
  type UiMenuNode,
} from './index'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

// Slot contents as separate functions, to keep the render functions flat
const exportItems = () => [
  h(UiMenuItem, { value: 'csv' }, () => 'CSV'),
  h(UiMenuItem, { value: 'xlsx' }, () => 'Excel'),
  h(UiMenuItem, { value: 'pi-xml', disabled: true }, () => 'PI-XML'),
]

const exportSub = () => [
  h(UiMenuSubTrigger, null, () => 'Export as'),
  h(UiMenuSubContent, null, exportItems),
]

const menuItems = () => [
  h(UiMenuItem, { value: 'refresh' }, () => 'Refresh'),
  h(UiMenuItem, { value: 'download' }, () => 'Download'),
  h(UiMenuSeparator),
  h(UiMenuSub, null, exportSub),
]

const menu = () => [
  h(UiMenuTrigger, { variant: 'outlined' }, () => 'Actions'),
  h(UiMenuContent, null, menuItems),
]

export const Nested = defineComponent({
  props: {
    theme: { type: String, default: 'light' },
    density: { type: String, default: 'compact' },
  },
  setup(props) {
    const action = ref('')
    const onAction = (value: string) => (action.value = value)
    return () =>
      frame(props as FrameProps, () => [
        h(UiMenu, { onAction }, menu),
        h('output', { 'data-testid': 'action' }, action.value),
      ])
  },
})

// The shape of the ColumnItems of HierarchicalMenu
const tree: UiMenuNode[] = [
  {
    id: 'rivers',
    name: 'Rivers',
    icon: 'mdi-waves',
    children: [
      {
        id: 'rhine',
        name: 'Rhine',
        children: [
          { id: 'lobith', name: 'Lobith', to: '/topology/lobith' },
          { id: 'kaub', name: 'Kaub', to: '/topology/kaub' },
        ],
      },
      { id: 'meuse', name: 'Meuse', to: '/topology/meuse' },
    ],
  },
  { id: 'reports', name: 'Reports', icon: 'mdi-file-document' },
  {
    id: 'docs',
    name: 'Documentation',
    href: 'https://example.com/docs',
    target: '_blank',
    appendIcon: 'mdi-open-in-new',
  },
  { id: 'archive', name: 'Archive', to: '/archive', disabled: true },
]

export const NestedData = defineComponent({
  props: frameProps,
  setup(props) {
    const selected = ref('')
    const onSelect = (item: UiMenuNode) => (selected.value = item.id)
    return () =>
      frame(props as FrameProps, () => [
        h(UiNestedMenu, {
          items: tree,
          label: 'Navigate',
          variant: 'outlined',
          onSelect,
        }),
        h('output', { 'data-testid': 'selected' }, selected.value),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Nested, NestedData)
