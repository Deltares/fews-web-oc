// Vuetify
import '@/styles/main.scss'
import '@mdi/font/css/materialdesignicons.css'
import { createVuetify } from 'vuetify'
import { i18n, localeMessagesRevision } from './i18n'
import { syncVuetifyLocale } from './vuetifyLocale'
import { RESOURCE_ICON_SET } from '@/lib/icons'
import { resourceIconSet } from './resourceIconSet'
import { useTheme } from '@/services/useTheme'
import { breakpoints, mobileBreakpoint } from '@/services/useBreakpoints'
import { tooltipTouchActivatorProps } from './tooltipTouch'

const vuetify = createVuetify({
  theme: {
    // Follows src/services/useTheme, see syncTheme in main.ts
    defaultTheme: useTheme().name.value,
  },
  icons: {
    sets: {
      // fews:<resource> in Vuetify icon props, rendered by UiIcon
      [RESOURCE_ICON_SET]: resourceIconSet,
    },
  },
  // Vuetify's own locale adapter; syncVuetifyLocale below keeps it on the
  // vue-i18n locale and the `$vuetify` messages loaded into vue-i18n.
  // Vuetify components that switch layout themselves (navigation drawer,
  // slide group/tabs, date input) use the same breakpoints as
  // src/services/useBreakpoints. The grid classes (v-col sm="…") are CSS and
  // keep Vuetify's own breakpoints.
  display: {
    mobileBreakpoint: breakpoints[mobileBreakpoint],
    thresholds: {
      xs: 0,
      sm: breakpoints.sm,
      md: breakpoints.md,
      lg: breakpoints.lg,
      xl: breakpoints.xl,
      xxl: breakpoints['2xl'],
    },
  },
  defaults: {
    VBtn: {
      variant: 'text',
    },
    // A long press opens a tooltip on touch screens, see tooltipTouch.ts
    VTooltip: {
      activatorProps: tooltipTouchActivatorProps,
    },
  },
})

syncVuetifyLocale(vuetify.locale, i18n.global, localeMessagesRevision)

export default vuetify
