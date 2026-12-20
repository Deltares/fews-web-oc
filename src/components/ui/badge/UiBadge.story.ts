import { defineComponent, h } from 'vue'
import UiBadge from './UiBadge.vue'
import UiIconButton from '../button/UiIconButton.vue'
import UiIcon from '../icon/UiIcon.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'
import { row } from '../storyParts'

export const Badges = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h('div', { style: `${row}; gap: 24px; align-items: center` }, [
          h(
            UiBadge,
            { content: 3, label: '3 new messages', 'data-testid': 'count' },
            () => h(UiIconButton, { icon: 'mdi-bell', label: 'Messages' }),
          ),
          h(UiBadge, { content: 120, max: 99, 'data-testid': 'max' }, () =>
            h(UiIcon, { name: 'mdi-email' }),
          ),
          h(UiBadge, { dot: true, color: 'error', 'data-testid': 'dot' }, () =>
            h(UiIcon, { name: 'mdi-alert' }),
          ),
          h(
            UiBadge,
            { content: 'new', inline: true, 'data-testid': 'inline' },
            () => 'Tasks',
          ),
        ]),
      )
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Badges)
