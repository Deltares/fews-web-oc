import { computed, readonly, shallowRef, watch, type Ref } from 'vue'
import type { ThemeInstance } from 'vuetify'
import { configManager } from '@/services/application-config'
import { getResourcesStaticUrl } from '@/lib/fews-config'
import { useTheme } from '@/services/useTheme'
import type { UserSettingsOverride } from '@/lib/user-settings/deserializeUserSettings'
import { parseBrandingConfig, type BrandingConfig } from './config'
import {
  brandPaletteCss,
  generateBrandPalette,
  vuetifyThemeColors,
  type BrandPalette,
} from './palette'
import {
  appBarCss,
  generateAppBarPalette,
  hasAppBarPalette,
  isDarkBackground,
  type AppBarPalette,
} from './appBar'

export type { BrandingConfig } from './config'
export { parseBrandingConfig } from './config'
export { generateBrandPalette } from './palette'
export { APP_BAR_TEXT_VARIABLE, generateAppBarPalette } from './appBar'

/** The name of the WebOC without a branding config or `VITE_APP_NAME` */
export const DEFAULT_APP_NAME = 'Delft-FEWS Web OC'

const DEFAULT_LOGO = `${import.meta.env.BASE_URL}images/logo.png`

const emptyPalette = (): BrandPalette => ({ light: {}, dark: {}, warnings: [] })

/*
 * The branding of the WebOC, shared by the whole application like the theme.
 * Set once at startup from app-config.json; without it the WebOC looks as
 * before (the Deltares default).
 */
const branding = shallowRef<BrandingConfig>({})
const palette = shallowRef<BrandPalette>(emptyPalette())
const appBarPalette = shallowRef<AppBarPalette>({ warnings: [] })
/**
 * The background colour of the app bar as shown, from `getComputedStyle`,
 * set by `useAppBarStyle`. Decides which logo the app bar shows.
 */
const appBarColors = shallowRef<{ background?: string; text?: string }>({})

/**
 * Sets the branding from the `VITE_BRANDING` config value (an object or a
 * JSON string). Invalid options and colours without enough contrast are
 * reported as a console warning; they never break the WebOC.
 */
export function setBranding(raw: unknown): void {
  const { branding: config, errors } = parseBrandingConfig(raw)
  if (errors.length > 0) {
    console.warn(
      `[branding] VITE_BRANDING: invalid options were ignored:\n- ${errors.join('\n- ')}`,
    )
  }
  const generated = generateBrandPalette(config.colors ?? {})
  const appBar = generateAppBarPalette(config.appBar, generated)
  const warnings = [...generated.warnings, ...appBar.warnings]
  if (warnings.length > 0) {
    console.warn(
      `[branding] VITE_BRANDING colours:\n- ${warnings.join('\n- ')}`,
    )
  }
  branding.value = config
  palette.value = generated
  appBarPalette.value = appBar
}

/**
 * Sets the colours of the app bar as shown (computed CSS colours, or
 * undefined without an app bar), so the app bar logo can follow them.
 */
export function setAppBarColors(
  colors: { background?: string; text?: string } = {},
): void {
  appBarColors.value = colors
}

/**
 * Whether the app bar is dark. Its text colour decides: without branding
 * `appBar`, Vuetify picks white or black text with its own (APCA) rule, which
 * differs from WCAG for mid colours, and the logo has to match the icons and
 * text next to it. Falls back to the background, then undefined.
 */
function isAppBarDark(): boolean | undefined {
  const { background, text } = appBarColors.value
  const darkText = isDarkBackground(text)
  if (darkText !== undefined) return !darkText
  return isDarkBackground(background)
}

/**
 * The URL of a branding image or style sheet: absolute URLs (`https://…`,
 * `data:…`) and paths from the root of the server (`/…`) are used as they
 * are, other paths are files in the WebResourceFiles of the FEWS config,
 * like `VITE_LOGIN_STYLESHEET_URL`.
 */
export function resolveBrandingResource(path: string): string {
  return /^(?:[a-z][\d+.a-z-]*:|\/)/i.test(path)
    ? path
    : getResourcesStaticUrl(path)
}

/** The app name: the branding, `VITE_APP_NAME`, or the default */
export function brandingAppName(): string {
  return (
    branding.value.appName ??
    configManager.getWithDefault('VITE_APP_NAME', DEFAULT_APP_NAME)
  )
}

/** The configured favicon URL, if any */
export function brandingFavicon(): string | undefined {
  const favicon = branding.value.favicon
  return favicon ? resolveBrandingResource(favicon) : undefined
}

/**
 * The branding for components: app name, logo for the current theme and
 * login background. Works inside and outside components.
 */
export function useBranding() {
  const { isDark } = useTheme()
  return {
    config: readonly(branding) as Readonly<Ref<BrandingConfig>>,
    appName: computed(brandingAppName),
    showAppNameInAppBar: computed(
      () => branding.value.showAppNameInAppBar ?? false,
    ),
    /**
     * The configured logo for the page theme, if any: the logo for dark
     * backgrounds in the dark theme. For the login page.
     */
    logo: computed(() => {
      const logo = branding.value.logo
      if (!logo) return undefined
      return resolveBrandingResource(isDark.value ? logo.dark : logo.light)
    }),
    /**
     * The configured logo for the app bar, if any: the logo for dark
     * backgrounds when the app bar has light (white) text, whatever the page
     * theme. Without a known app bar colour it follows the page theme.
     */
    appBarLogo: computed(() => {
      const logo = branding.value.logo
      if (!logo) return undefined
      const dark = isAppBarDark() ?? isDark.value
      return resolveBrandingResource(dark ? logo.dark : logo.light)
    }),
    loginBackground: computed(() => {
      const background = branding.value.loginBackground
      return background ? resolveBrandingResource(background) : undefined
    }),
  }
}

/**
 * The app bar logo: the branding logo, the `icons.logo` of the FEWS config,
 * or the Deltares logo.
 */
export function appBarLogo(
  brandLogo: string | undefined,
  configuredLogo: string | undefined,
): string {
  if (brandLogo) return brandLogo
  return configuredLogo ? getResourcesStaticUrl(configuredLogo) : DEFAULT_LOGO
}

/**
 * The defaults of the `ui.shape` and `ui.preset` user settings from the
 * branding, merged with the `default-user-settings.json` overrides of the
 * FEWS config. A setting in that file wins over the branding, property by
 * property.
 */
export function withBrandingOverrides(
  overrides: UserSettingsOverride[],
): UserSettingsOverride[] {
  const { shape, shapeLocked, preset, presetLocked } = branding.value
  return [
    ['ui.shape', shape, shapeLocked] as const,
    ['ui.preset', preset, presetLocked] as const,
  ].reduce((result, [id, value, locked]) => {
    if (value === undefined && !locked) return result
    const brand: UserSettingsOverride = { id }
    if (value !== undefined) brand.value = value
    if (locked) brand.enabled = false
    const configured = result.find((o) => o.id === id)
    return [
      { ...brand, ...configured },
      ...result.filter((o) => o !== configured),
    ]
  }, overrides)
}

/** The Vuetify theme instance, as far as the branding needs it */
export type VuetifyThemeTarget = Pick<ThemeInstance, 'themes'>
type VuetifyColors = ThemeInstance['themes']['value'][string]['colors']

const TOKENS_ID = 'weboc-branding-tokens'
const APP_BAR_ID = 'weboc-branding-app-bar'
const FONT_ID = 'weboc-branding-font'

function setHeadElement<K extends 'style' | 'link'>(
  tag: K,
  id: string,
  apply: ((element: HTMLElementTagNameMap[K]) => void) | undefined,
): void {
  let element = document.getElementById(id) as HTMLElementTagNameMap[K] | null
  if (!apply) {
    element?.remove()
    return
  }
  if (!element) {
    element = document.createElement(tag)
    element.id = id
    document.head.appendChild(element)
  }
  apply(element)
}

function setAttribute(element: HTMLElement, name: string, value?: string) {
  if (value === undefined) element.removeAttribute(name)
  else element.setAttribute(name, value)
}

function setProperty(element: HTMLElement, name: string, value?: string) {
  if (value === undefined) element.style.removeProperty(name)
  else element.style.setProperty(name, value)
}

/**
 * Keeps the Vuetify theme colours in step with the brand, while Vuetify is
 * still in use. The original colours are restored without a brand.
 */
function syncVuetifyColors(
  target: VuetifyThemeTarget,
  brandPalette: BrandPalette,
  original: Record<string, Partial<VuetifyColors>>,
) {
  const colors = vuetifyThemeColors(brandPalette)
  for (const theme of ['light', 'dark'] as const) {
    const themeColors = target.themes.value[theme]?.colors
    if (!themeColors) continue
    original[theme] ??= Object.fromEntries(
      ['primary', 'on-primary', 'secondary', 'on-secondary'].map((name) => [
        name,
        themeColors[name],
      ]),
    )
    for (const [name, value] of Object.entries(original[theme])) {
      const next = colors[theme][name] ?? value
      if (next === undefined) delete themeColors[name]
      else themeColors[name] = next
    }
  }
}

/**
 * Applies the branding to `<html>` and keeps it applied: the brand colour
 * tokens, the app bar colours, the Vuetify theme colours, the style options of #2453
 * (`data-border`, `data-elevation`, `data-button-text`) and the font. The
 * shape goes through the `ui.shape` user setting, the title and favicon
 * through usePageMetadata. Returns a function that stops it.
 */
export function syncBranding(
  options: {
    vuetifyTheme?: VuetifyThemeTarget
    element?: HTMLElement
  } = {},
): () => void {
  const { vuetifyTheme, element = document.documentElement } = options
  const original: Record<
    string,
    Record<string, string | number | undefined>
  > = {}
  return watch(
    [branding, palette, appBarPalette],
    ([config, brandPalette, appBar]) => {
      const css = brandPaletteCss(brandPalette)
      setHeadElement(
        'style',
        TOKENS_ID,
        css ? (style) => (style.textContent = css) : undefined,
      )
      // The app bar variables; they win over the custom style sheet
      setHeadElement(
        'style',
        APP_BAR_ID,
        hasAppBarPalette(appBar)
          ? (style) =>
              (style.textContent = appBarCss(appBar, resolveBrandingResource))
          : undefined,
      )
      if (vuetifyTheme) syncVuetifyColors(vuetifyTheme, brandPalette, original)

      setAttribute(element, 'data-border', config.border)
      setAttribute(element, 'data-elevation', config.elevation)
      setAttribute(element, 'data-button-text', config.buttonText)

      // Inline, so it wins over the --font-family of the custom style sheet
      const family = config.font?.family
      setProperty(element, '--font-family', family)
      setProperty(element, '--v-font-body', family)
      const fontUrl = config.font?.url
      setHeadElement(
        'link',
        FONT_ID,
        fontUrl
          ? (link) => {
              link.rel = 'stylesheet'
              link.href = resolveBrandingResource(fontUrl)
            }
          : undefined,
      )
    },
    { immediate: true },
  )
}
