import { defineComponent, h } from 'vue'
import UiSkeleton from './UiSkeleton.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

export const Skeletons = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h('div', { style: 'display: grid; gap: 16px; max-width: 480px' }, [
          h(UiSkeleton, { type: 'heading' }),
          h(UiSkeleton, { type: 'text' }),
          h(UiSkeleton, { type: 'list-item' }),
          h(UiSkeleton, {
            type: 'list-item-two-line',
            label: 'Loading locations',
          }),
          h(UiSkeleton, { type: 'image', height: 120 }),
        ]),
      )
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Skeletons)
