import { defineComponent, h } from 'vue'
import {
  UiCard,
  UiCardActions,
  UiCardText,
  UiCardTitle,
  UiSheet,
  type UiCardVariant,
} from './index'
import UiButton from '../button/UiButton.vue'
import UiIconButton from '../button/UiIconButton.vue'
import UiSpacer from '../layout/UiSpacer.vue'
import { frame, frameProps, type FrameProps } from '../storyFrame'

const variants: UiCardVariant[] = ['elevated', 'outlined', 'flat', 'tonal']

export const Cards = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h(
          'div',
          {
            class: 'tw:grid tw:grid-cols-2 tw:gap-4',
            style: 'max-width: 640px',
          },
          [
            ...variants.map((variant) =>
              h(
                UiCard,
                {
                  variant,
                  title: `Card ${variant}`,
                  subtitle: 'Subtitle',
                  text: 'Some text in the card.',
                  prependIcon: 'mdi-information',
                  'data-testid': `card-${variant}`,
                },
                {
                  append: () =>
                    h(UiIconButton, {
                      icon: 'mdi-dots-vertical',
                      label: 'More',
                    }),
                  actions: () => [
                    h(UiSpacer),
                    h(UiButton, null, () => 'Cancel'),
                    h(UiButton, { variant: 'filled' }, () => 'Save'),
                  ],
                },
              ),
            ),
            h(
              UiCard,
              {
                loading: true,
                variant: 'outlined',
                'data-testid': 'card-loading',
              },
              () => [
                h(UiCardTitle, { tag: 'h3' }, () => 'Composed card'),
                h(UiCardText, null, () => 'Built from the parts.'),
                h(UiCardActions, null, () => h(UiButton, null, () => 'Open')),
              ],
            ),
          ],
        ),
      )
  },
})

export const Sheets = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h('div', { class: 'tw:flex tw:flex-wrap tw:gap-4' }, [
          h(UiSheet, { class: 'tw:p-4', 'data-testid': 'sheet' }, () => 'Flat'),
          h(
            UiSheet,
            { class: 'tw:p-4', variant: 'outlined', rounded: true },
            () => 'Outlined',
          ),
          h(
            UiSheet,
            { class: 'tw:p-4', variant: 'elevated', rounded: true },
            () => 'Elevated',
          ),
          h(
            UiSheet,
            { class: 'tw:p-4', color: 'surface-light', rounded: true },
            () => 'Surface light',
          ),
          h(
            UiSheet,
            { class: 'tw:p-4', color: 'background' },
            () => 'Background',
          ),
        ]),
      )
  },
})
