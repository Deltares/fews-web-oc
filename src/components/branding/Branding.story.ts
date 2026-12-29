import {
  defineComponent,
  h,
  onUnmounted,
  ref,
  watchEffect,
  type PropType,
} from 'vue'
import { setDocumentStyles } from '@/lib/css/documentStyles'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import { VBtn } from 'vuetify/components'
import UiButton from '@/components/ui/button/UiButton.vue'
import { row } from '@/components/ui/storyParts'
import AppBarBrand from './AppBarBrand.vue'
import { useAppBarStyle } from './useAppBarStyle'
import LoginView from '@/views/auth/LoginView.vue'
import { setBranding } from '@/services/useBranding'
import { useTheme, type ThemeName } from '@/services/useTheme'
import { useDynamicCss } from '@/services/useDynamicCss'
import { usePageMetadata } from '@/services/usePageMetadata'
import { DEFAULT_SHAPE, setShape } from '@/services/useShape'
import { useShapeFromUserSettings } from '@/services/useShape/userSettings'
import { useUserSettingsStore } from '@/stores/userSettings'

function svg(content: string) {
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" ${content}</svg>`,
  )}`
}

const logo = (fill: string) =>
  svg(
    `width="120" height="36" viewBox="0 0 120 36"><rect width="36" height="36" rx="8" fill="${fill}"/><text x="44" y="25" font-family="sans-serif" font-size="20" font-weight="700" fill="${fill}">ACME</text>`,
  )

/**
 * A test brand. The yellow secondary colour fails WCAG AA on white, so the
 * light theme gets an adjusted one. The logo is green for light backgrounds
 * and white for dark ones. The images are data URLs, so the stories need no
 * server.
 */
export const TEST_BRAND = {
  appName: 'Acme Flood Forecasting',
  showAppNameInAppBar: true,
  logo: { light: logo('#0b6e4f'), dark: logo('#ffffff') },
  colors: { primary: '#0b6e4f', secondary: '#ffcc00' },
  loginBackground: svg(
    `width="16" height="9"><defs><linearGradient id="g"><stop offset="0" stop-color="#0b6e4f"/><stop offset="1" stop-color="#ffcc00"/></linearGradient></defs><rect width="16" height="9" fill="url(#g)"/>`,
  ),
  shape: 'pill',
  buttonText: 'uppercase',
}

/**
 * App bars of the test brand (#2459): a light one (black text, the logo for
 * light backgrounds) and a dark one, the brand colour, in both themes
 */
export const TEST_APP_BARS = {
  light: { color: '#ffcc00' },
  primary: { color: { light: 'primary', dark: '#0b3d2e' } },
} as const

export type TestAppBar = keyof typeof TEST_APP_BARS

const brandProps = {
  /** Shows the test brand; without it the Deltares default */
  brand: { type: Boolean, default: false },
  /** An app bar colour of the test brand; without it the style sheet's */
  appBar: { type: String as PropType<TestAppBar | ''>, default: '' },
  theme: { type: String as PropType<ThemeName>, default: 'light' },
  /** The app bar colour of the custom style sheet; the Deltares navy */
  styleSheetBar: { type: String, default: '#080c80' },
}

/**
 * The app bar colour of a custom style sheet, as the WebOC loads it. By
 * default the navy of the Deltares style sheet
 * (public/weboc-default-style.css) in both themes, as the stories had it
 * before #2459, so the screenshots without branding stay the same.
 */
function useStoryStyleSheet(color: string) {
  const id = 'story-custom-style-sheet'
  setDocumentStyles(id, `:root { --weboc-app-bar-bg-color: ${color}; }`)
  onUnmounted(() => setDocumentStyles(id, undefined))
}

/**
 * Sets the branding and the theme of <html> for the story, and resets them.
 * The shape takes the same path as in the WebOC: the branding gives the
 * default of the ui.shape user setting.
 */
function useStoryBranding(props: {
  brand: boolean
  appBar: TestAppBar | ''
  theme: ThemeName
}) {
  const theme = useTheme()
  const userSettings = useUserSettingsStore()
  const initialTheme = theme.setting.value
  useShapeFromUserSettings()
  watchEffect(() => {
    setBranding(
      props.brand
        ? {
            ...TEST_BRAND,
            ...(props.appBar ? { appBar: TEST_APP_BARS[props.appBar] } : {}),
          }
        : undefined,
    )
    theme.setSetting(props.theme)
    userSettings.initializeWithWebResources()
  })
  onUnmounted(() => {
    setBranding(undefined)
    theme.setSetting(initialTheme)
    setShape(DEFAULT_SHAPE)
  })
}

/**
 * The app bar with the brand (logo and name), its colour from the style
 * sheet or the branding as in the WebOC, and buttons that use the brand
 * colour tokens: ours and Vuetify's.
 */
export const AppBar = defineComponent({
  props: brandProps,
  setup(props) {
    useStoryStyleSheet(props.styleSheetBar)
    useStoryBranding(props)
    const appBar = ref()
    const { style } = useAppBarStyle(appBar)
    return () =>
      h('div', { style: 'height: 220px' }, [
        h(
          UiToolbar,
          {
            ref: appBar,
            tag: 'header',
            color: 'transparent',
            style: style.value,
            'data-testid': 'app-bar',
          },
          { prepend: () => h(AppBarBrand, { to: '/' }) },
        ),
        h('main', { class: 'tw:bg-background' }, [
          h('div', { style: `${row}; padding: 16px` }, [
            h(UiButton, { variant: 'filled' }, () => 'Save'),
            h(UiButton, { variant: 'outlined' }, () => 'Cancel'),
            h(
              VBtn,
              { color: 'primary', variant: 'flat', 'data-testid': 'v-btn' },
              () => 'Vuetify',
            ),
            h(
              VBtn,
              {
                color: 'secondary',
                variant: 'flat',
                'data-testid': 'v-btn-secondary',
              },
              () => 'Secondary',
            ),
          ]),
        ]),
      ])
  },
})

/** The login page with the brand logo, name and background */
export const Login = defineComponent({
  props: brandProps,
  setup(props) {
    useStoryBranding(props)
    // The default login style sheet, added by the WebOC at startup
    useDynamicCss(`${import.meta.env.BASE_URL}css/login.css`)
    // As in App.vue
    usePageMetadata({}, { pageName: 'Sign in' })
    return () => h(LoginView)
  },
})
