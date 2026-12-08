import { defineComponent, h, onUnmounted } from 'vue'
import { VBtn, VCard, VCardText } from 'vuetify/components'
import UiButton from '../button/UiButton.vue'
import { useTheme } from '@/services/useTheme'

/** Text that is green in a light and orange in a dark theme. */
function probe(testId: string, text: string) {
  return h(
    'span',
    {
      'data-testid': testId,
      class: 'tw:text-success tw:dark:text-warning',
    },
    text,
  )
}

/**
 * The WebOC theme with a Vuetify component next to one of ours, to check that
 * both always show the same theme. Uses the theme of <html>, not a frame.
 */
export const Toggle = defineComponent({
  setup() {
    const theme = useTheme()
    const initialSetting = theme.setting.value
    onUnmounted(() => theme.setSetting(initialSetting))

    return () =>
      h(
        'div',
        {
          'data-density': 'compact',
          class: 'tw:bg-background tw:text-on-surface',
          style: 'display: grid; gap: 16px; padding: 16px',
        },
        [
          h('div', { style: 'display: flex; gap: 8px' }, [
            h(
              UiButton,
              {
                variant: 'outlined',
                onClick: () =>
                  theme.setSetting(theme.isDark.value ? 'light' : 'dark'),
              },
              () => 'Toggle theme',
            ),
            h('output', { 'data-testid': 'theme' }, theme.name.value),
          ]),
          h(VCard, { 'data-testid': 'vuetify-card', title: 'Vuetify' }, () =>
            h(VCardText, () => [
              h(
                VBtn,
                { color: 'primary', variant: 'flat', 'data-testid': 'v-btn' },
                () => 'Vuetify button',
              ),
            ]),
          ),
          h(
            'div',
            {
              'data-testid': 'ui-card',
              class:
                'tw:bg-surface tw:text-on-surface tw:shadow-raised tw:rounded-container tw:p-4',
            },
            [
              h(UiButton, { variant: 'filled' }, () => 'Our button'),
              ' ',
              probe('probe', 'Follows the theme'),
            ],
          ),
          h(
            'div',
            {
              'data-theme': 'light',
              'data-testid': 'light-subtree',
              class: 'tw:bg-surface tw:p-4',
            },
            [
              probe('light-probe', 'Always light'),
              h(
                'div',
                { 'data-theme': 'dark', class: 'tw:bg-surface tw:p-4' },
                probe('dark-probe', 'Always dark'),
              ),
            ],
          ),
        ],
      )
  },
})
