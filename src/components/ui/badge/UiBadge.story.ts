import { defineComponent, h } from 'vue'
import UiBadge from './UiBadge.vue'
import UiCountBadge from './UiCountBadge.vue'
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

export const CountBadges = defineComponent({
  props: frameProps,
  setup(props) {
    const button = (label: string, count: number, quiet = false) =>
      h(
        UiIconButton,
        {
          icon: 'mdi-database-import-outline',
          label,
          'aria-description': `Failed: ${count}`,
        },
        () => h(UiCountBadge, { count, quiet }),
      )
    return () =>
      frame(props as FrameProps, () =>
        h('div', { style: `${row}; gap: 24px; align-items: center` }, [
          button('New failures', 1),
          button('Seen failures', 2, true),
          button('Many failures', 120),
          h(UiCountBadge, { count: 3, inline: true }),
          h(UiCountBadge, { count: 3, inline: true, quiet: true }),
          // Of something that is not wrong
          h(
            UiIconButton,
            {
              icon: 'mdi-chart-box-multiple-outline',
              label: 'Non-current data',
              'aria-description': '2 picked runs',
            },
            () => h(UiCountBadge, { count: 2, color: 'primary' }),
          ),
          h(UiCountBadge, { count: 2, inline: true, color: 'primary' }),
        ]),
      )
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Badges, CountBadges)
