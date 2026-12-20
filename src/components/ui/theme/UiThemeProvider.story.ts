import { defineComponent, h } from 'vue'
import UiThemeProvider from './UiThemeProvider.vue'
import UiButton from '../button/UiButton.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

/** A part of the page in the other theme, and one that keeps it */
export const Provider = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () => [
        h('p', { 'data-testid': 'outside' }, 'Outside'),
        h(
          UiThemeProvider,
          {
            theme: props.theme === 'dark' ? 'light' : 'dark',
            withBackground: true,
            class: 'tw:p-4',
            'data-testid': 'provider',
          },
          () => [
            h('p', { 'data-testid': 'inside' }, 'Inside'),
            h(UiButton, { variant: 'filled' }, () => 'Ours'),
          ],
        ),
        h(
          UiThemeProvider,
          { withBackground: true, class: 'tw:p-4', 'data-testid': 'inherit' },
          () => 'Keeps the theme',
        ),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Provider)
