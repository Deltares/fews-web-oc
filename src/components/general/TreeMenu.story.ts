import { defineComponent, h, ref } from 'vue'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import type { ColumnItem } from './ColumnItem'
import TreeMenu from './TreeMenu.vue'
import LeafNodeButtons from './LeafNodeButtons.vue'

export const items: ColumnItem[] = [
  {
    id: 'rivers',
    name: 'Rivers',
    thresholdCount: 12,
    children: [
      { id: 'levels', name: 'Water levels', to: '/levels', thresholdCount: 4 },
      { id: 'flows', name: 'Discharges', to: '/flows' },
    ],
  },
  {
    id: 'meteo',
    name: 'Meteorology',
    children: [{ id: 'rain', name: 'Rainfall', to: '/rain' }],
  },
  {
    id: 'manual',
    name: 'Manual',
    href: 'https://example.com/manual',
  },
]

export const Tree = defineComponent({
  props: frameProps,
  setup(props) {
    const open = ref<string[]>([])
    return () =>
      frame(props as FrameProps, () =>
        h('div', { style: 'height: 280px; width: 280px' }, [
          h(TreeMenu, {
            items,
            active: 'levels',
            open: open.value,
            'onUpdate:open': (value: string[]) => (open.value = value),
          }),
        ]),
      )
  },
})

const leafNodes: ColumnItem[] = [
  { id: 'nwp1', name: 'Regional NWP', to: '/nwp1' },
  { id: 'nwp4', name: 'Regional NWP 4x4', to: '/nwp4', thresholdCount: 2 },
  {
    id: 'docs',
    name: 'Documentation',
    href: 'https://example.com',
    icon: 'mdi-open-in-new',
  },
]

export const LeafNodes = defineComponent({
  props: frameProps,
  setup(props) {
    const active = ref('nwp1')
    return () =>
      frame(props as FrameProps, () => [
        h(LeafNodeButtons, {
          items: leafNodes,
          activeNodeId: active.value,
          'onUpdate:activeNodeId': (value: string) => (active.value = value),
        }),
        h('output', { 'data-testid': 'active' }, active.value),
      ])
  },
})

export const Matrix = matrixOf(Tree, LeafNodes)
