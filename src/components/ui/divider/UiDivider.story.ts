import { defineComponent, h } from 'vue'
import UiDivider from './UiDivider.vue'
import UiSpacer from '../layout/UiSpacer.vue'
import UiLabel from '../label/UiLabel.vue'
import UiButton from '../button/UiButton.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

export const Layout = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h('div', { style: 'display: grid; gap: 12px; max-width: 480px' }, [
          h(
            'div',
            {
              'data-testid': 'toolbar',
              style: 'display: flex; align-items: center; gap: 8px',
            },
            [
              h(UiButton, null, () => 'Back'),
              h(UiDivider, { vertical: true, 'data-testid': 'vertical' }),
              h(UiButton, null, () => 'Edit'),
              h(UiSpacer),
              h(UiButton, { variant: 'filled' }, () => 'Save'),
            ],
          ),
          h(UiDivider, { 'data-testid': 'horizontal' }),
          h(UiDivider, { decorative: true, 'data-testid': 'decorative' }),
          h('div', { style: 'display: grid; gap: 4px' }, [
            h(UiLabel, { for: 'story-name' }, () => 'Name'),
            h('input', { id: 'story-name' }),
          ]),
        ]),
      )
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Layout)
