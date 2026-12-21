import { defineComponent, h, ref } from 'vue'
import type { Overlay } from '@/services/useOverlays'
import OverlayPanel from './OverlayPanel.vue'

const Example = defineComponent({
  setup() {
    const layers = ref<Overlay[]>([
      { type: 'gridLayer', visible: true, opacity: 1 },
      { type: 'overLay', id: 'Roads', visible: true, opacity: 1 },
      {
        type: 'externalOverLay',
        id: 'Water',
        name: 'Water',
        visible: true,
        opacity: 1,
      },
    ])
    return () =>
      h('div', { style: 'width:320px' }, [
        h(OverlayPanel, {
          layer: undefined,
          capabilities: undefined,
          overlays: layers.value,
          'onUpdate:overlays': (value: Overlay[]) => (layers.value = value),
        }),
        h('output', layers.value.map((layer) => layer.id ?? 'grid').join(',')),
      ])
  },
})
export const Layers = () => h(Example)

const Scrolling = defineComponent({
  setup() {
    const layers = ref<Overlay[]>(
      Array.from({ length: 12 }, (_, i) => ({
        type: 'overLay',
        id: `Layer ${i + 1}`,
        visible: true,
        opacity: 1,
      })),
    )
    return () =>
      h('div', [
        h(
          'div',
          {
            'data-testid': 'scroller',
            style: 'width:320px;height:200px;overflow:auto',
          },
          h(OverlayPanel, {
            layer: undefined,
            capabilities: undefined,
            overlays: layers.value,
            'onUpdate:overlays': (value: Overlay[]) => (layers.value = value),
          }),
        ),
        h('output', layers.value.map((layer) => layer.id).join(',')),
      ])
  },
})
export const ScrollingLayers = () => h(Scrolling)
