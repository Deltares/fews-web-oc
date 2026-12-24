import { defineComponent, h, ref } from 'vue'
import UiSplitView from './UiSplitView.vue'
import UiButton from '../button/UiButton.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

const pane = (name: string, text: string) => () =>
  h('div', { 'data-testid': name, style: 'height: 100%; padding: 12px' }, text)

/** A map with a side panel next to it, in pixels or as a share */
export const SidePanel = defineComponent({
  props: {
    ...frameProps,
    unit: { type: String, default: 'px' },
    defaultSize: { type: Number, default: 300 },
    width: { type: String, default: '100%' },
    stored: { type: Number, default: null },
    preferredMain: { type: Number, default: undefined },
  },
  setup(props) {
    const size = ref<number | null>(props.stored)
    const open = ref(true)
    const expanded = ref(false)
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: flex; gap: 8px; margin-bottom: 8px' }, [
          h(UiButton, { onClick: () => (open.value = !open.value) }, () =>
            open.value ? 'Close panel' : 'Open panel',
          ),
          h(
            UiButton,
            { onClick: () => (expanded.value = !expanded.value) },
            () => (expanded.value ? 'Restore' : 'Maximize'),
          ),
          h('output', { 'data-testid': 'size' }, String(size.value)),
        ]),
        h(
          'div',
          {
            style: `height: 240px; width: ${props.width}; border: 1px solid var(--ui-border)`,
          },
          h(
            UiSplitView,
            {
              label: 'Resize side panel',
              defaultSize: props.defaultSize,
              unit: props.unit as 'px' | '%',
              open: open.value,
              expanded: expanded.value,
              minMain: 200,
              minSide: 150,
              preferredMain: props.preferredMain,
              size: size.value,
              'onUpdate:size': (value: number | null | undefined) =>
                (size.value = value ?? null),
            },
            {
              default: pane('main', 'Map'),
              side: pane('side', 'Side panel'),
            },
          ),
        ),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(SidePanel)
