// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import { createApp, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
}))
vi.mock('@/lib/fews-config', () => ({
  getResourcesStaticUrl: (resource: string) =>
    `https://fews.test/resources/static/${resource}`,
}))
vi.mock('@/services/useDefaultUserSettings', () => ({
  fetchWebResourcesDefaultUserSettings: () => Promise.resolve(overrides),
}))

let overrides: { id: string; value?: string; favorite?: boolean }[] = []
const STORAGE_KEY = 'weboc-user-settings-v1.0.0'
const brand = {
  appName: 'Acme',
  logo: { light: 'logo.svg', dark: '/dark.svg' },
  colors: { primary: '#0b6e4f' },
  font: { family: 'Inter', url: 'fonts/inter.css' },
  border: 'bold',
  elevation: 'flat',
  buttonText: 'uppercase',
}

/** Fresh modules, so the shared branding state does not leak */
async function importBranding() {
  vi.resetModules()
  return import('@/services/useBranding')
}

async function createUserSettingsStore() {
  const { useUserSettingsStore } = await import('@/stores/userSettings')
  const pinia = createPinia()
  pinia.use(piniaPluginPersistedstate)
  createApp({}).use(pinia)
  setActivePinia(pinia)
  return useUserSettingsStore()
}

function fakeVuetifyTheme() {
  return {
    themes: ref({
      light: { colors: { primary: '#1867C0', secondary: '#48A9A6' } },
      dark: { colors: { primary: '#2196F3', secondary: '#54B6B2' } },
    }),
  }
}

const html = document.documentElement

beforeEach(() => {
  overrides = []
  localStorage.clear()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  for (const name of ['data-border', 'data-elevation', 'data-button-text']) {
    html.removeAttribute(name)
  }
  html.removeAttribute('style')
  html.removeAttribute('data-theme')
  document.head.innerHTML = ''
})

describe('useBranding', () => {
  it('has the Deltares defaults without a config', async () => {
    const { useBranding, setBranding } = await importBranding()
    setBranding(undefined)
    const branding = useBranding()
    expect(branding.appName.value).toBe('Delft-FEWS Web OC')
    expect(branding.logo.value).toBeUndefined()
    expect(branding.loginBackground.value).toBeUndefined()
    expect(branding.showAppNameInAppBar.value).toBe(false)
    expect(console.warn).not.toHaveBeenCalled()
  })

  it('falls back to VITE_APP_NAME', async () => {
    const { useBranding } = await importBranding()
    const { configManager } = await import('@/services/application-config')
    configManager.update({ VITE_APP_NAME: 'From app-config' })
    expect(useBranding().appName.value).toBe('From app-config')
  })

  it('gives the logo of the current theme and resolves resources', async () => {
    const { useBranding, setBranding } = await importBranding()
    const { setThemeSetting } = await import('@/services/useTheme')
    setBranding({ ...brand, loginBackground: 'https://cdn.test/bg.jpg' })
    const branding = useBranding()

    setThemeSetting('light')
    expect(branding.logo.value).toBe(
      'https://fews.test/resources/static/logo.svg',
    )
    setThemeSetting('dark')
    expect(branding.logo.value).toBe('/dark.svg')
    expect(branding.loginBackground.value).toBe('https://cdn.test/bg.jpg')
    expect(branding.appName.value).toBe('Acme')
  })

  it('warns about invalid options and adjusted colours', async () => {
    const { setBranding } = await importBranding()
    setBranding({ shape: 'oval', colors: { primary: '#ffcc00' } })
    expect(console.warn).toHaveBeenCalledTimes(2)
    expect(vi.mocked(console.warn).mock.calls[0][0]).toContain(
      '"shape" must be one of',
    )
    expect(vi.mocked(console.warn).mock.calls[1][0]).toContain(
      'so #907300 is used instead',
    )
  })

  it('picks the app bar logo by the colours of the app bar', async () => {
    const { useBranding, setBranding, setAppBarColors } = await importBranding()
    const { setThemeSetting } = await import('@/services/useTheme')
    setBranding(brand)
    const branding = useBranding()
    const lightLogo = 'https://fews.test/resources/static/logo.svg'

    // A dark (navy) bar with white text: the logo for dark backgrounds, in
    // both themes
    setAppBarColors({
      background: 'rgb(8, 12, 128)',
      text: 'rgb(255, 255, 255)',
    })
    setThemeSetting('light')
    expect(branding.appBarLogo.value).toBe('/dark.svg')
    // The login page logo still follows the page theme
    expect(branding.logo.value).toBe(lightLogo)

    // A light (yellow) bar with black text in the dark theme
    setAppBarColors({
      background: 'rgb(249, 225, 30)',
      text: 'rgb(0, 0, 0)',
    })
    setThemeSetting('dark')
    expect(branding.appBarLogo.value).toBe(lightLogo)
    expect(branding.logo.value).toBe('/dark.svg')

    // A mid-blue style sheet bar: WCAG would pick black text, but Vuetify
    // shows white; the logo follows the text that is shown
    setAppBarColors({
      background: 'rgb(30, 136, 229)',
      text: 'rgb(255, 255, 255)',
    })
    setThemeSetting('light')
    expect(branding.appBarLogo.value).toBe('/dark.svg')

    // Without a text colour the background decides
    setAppBarColors({ background: 'rgb(8, 12, 128)' })
    expect(branding.appBarLogo.value).toBe('/dark.svg')

    // An unknown or transparent bar follows the page theme
    setAppBarColors({ background: 'rgba(0, 0, 0, 0)' })
    setThemeSetting('dark')
    expect(branding.appBarLogo.value).toBe('/dark.svg')
    setAppBarColors()
    setThemeSetting('light')
    expect(branding.appBarLogo.value).toBe(lightLogo)
  })

  it('warns about an app bar "primary" without a brand colour', async () => {
    const { setBranding } = await importBranding()
    setBranding({ appBar: 'primary' })
    expect(console.warn).toHaveBeenCalledTimes(1)
    expect(vi.mocked(console.warn).mock.calls[0][0]).toContain(
      'appBar "primary" needs colors.primary',
    )
  })

  it('picks the app bar logo: branding, FEWS config, Deltares', async () => {
    const { appBarLogo } = await importBranding()
    expect(appBarLogo('/brand.svg', 'fews.svg')).toBe('/brand.svg')
    expect(appBarLogo(undefined, 'fews.svg')).toBe(
      'https://fews.test/resources/static/fews.svg',
    )
    expect(appBarLogo(undefined, undefined)).toBe('/images/logo.png')
  })
})

describe('syncBranding', () => {
  it('changes nothing without a config', async () => {
    const { syncBranding } = await importBranding()
    const vuetifyTheme = fakeVuetifyTheme()
    const stop = syncBranding({ vuetifyTheme })
    expect(document.getElementById('weboc-branding-tokens')).toBeNull()
    expect(document.getElementById('weboc-branding-app-bar')).toBeNull()
    expect(html.getAttribute('style')).toBeNull()
    expect(html.hasAttribute('data-border')).toBe(false)
    expect(vuetifyTheme.themes.value).toEqual(fakeVuetifyTheme().themes.value)
    stop()
  })

  it('applies the brand to <html>, the head and Vuetify', async () => {
    const { syncBranding, setBranding } = await importBranding()
    const vuetifyTheme = fakeVuetifyTheme()
    const stop = syncBranding({ vuetifyTheme })
    setBranding(brand)
    await nextTick()

    const tokens = document.getElementById('weboc-branding-tokens')
    expect(tokens?.textContent).toContain('--ui-brand: #0b6e4f;')
    expect(tokens?.textContent).toContain('--ui-brand: #0f9a6f;')
    expect(html.dataset.border).toBe('bold')
    expect(html.dataset.elevation).toBe('flat')
    expect(html.dataset.buttonText).toBe('uppercase')
    expect(html.style.getPropertyValue('--font-family')).toBe('Inter')
    expect(html.style.getPropertyValue('--v-font-body')).toBe('Inter')
    expect(
      document.getElementById('weboc-branding-font')?.getAttribute('href'),
    ).toBe('https://fews.test/resources/static/fonts/inter.css')
    expect(vuetifyTheme.themes.value.light.colors).toEqual({
      primary: '#0b6e4f',
      'on-primary': '#ffffff',
      secondary: '#48A9A6',
    })
    expect(vuetifyTheme.themes.value.dark.colors).toMatchObject({
      primary: '#0f9a6f',
      'on-primary': '#000000',
    })

    // The colours of the bar are only set with an app bar config
    expect(document.getElementById('weboc-branding-app-bar')).toBeNull()
    setBranding({ ...brand, appBar: { color: 'primary', image: 'bar.jpg' } })
    await nextTick()
    const appBar = document.getElementById('weboc-branding-app-bar')
    expect(appBar?.textContent).toContain(
      '--weboc-app-bar-bg-color: #0b6e4f !important;',
    )
    expect(appBar?.textContent).toContain(
      'url("https://fews.test/resources/static/bar.jpg")',
    )
    // After the custom style sheet in the head, and it still wins
    const styleSheet = document.createElement('style')
    styleSheet.textContent = ':root { --weboc-app-bar-bg-color: #080c80; }'
    document.head.appendChild(styleSheet)
    expect(
      getComputedStyle(html).getPropertyValue('--weboc-app-bar-bg-color'),
    ).toBe('#0b6e4f')

    // Back to the defaults when the branding is removed
    setBranding(undefined)
    await nextTick()
    expect(document.getElementById('weboc-branding-app-bar')).toBeNull()
    expect(document.getElementById('weboc-branding-tokens')).toBeNull()
    expect(document.getElementById('weboc-branding-font')).toBeNull()
    expect(html.hasAttribute('data-border')).toBe(false)
    expect(html.style.getPropertyValue('--font-family')).toBe('')
    expect(vuetifyTheme.themes.value).toEqual(fakeVuetifyTheme().themes.value)
    stop()
  })
})

describe('branded shape', () => {
  async function storeWithBranding(config: object) {
    const { setBranding } = await importBranding()
    setBranding(config)
    const store = await createUserSettingsStore()
    await store.initializeWithWebResources()
    return store
  }

  it('is the default of the ui.shape user setting', async () => {
    const store = await storeWithBranding({ shape: 'pill' })
    expect(store.get('ui.shape')?.value).toBe('pill')
    expect(store.get('ui.shape')?.disabled).toBeUndefined()
  })

  it('can still be changed by the user, and is not stored', async () => {
    const store = await storeWithBranding({ shape: 'pill' })
    const setting = store.get('ui.shape')!
    store.add({ ...setting, value: 'square' } as typeof setting)
    await nextTick()
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(stored.items).toContainEqual({ id: 'ui.shape', value: 'square' })

    store.add({ ...setting, value: 'pill' } as typeof setting)
    await nextTick()
    const restored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(restored.items).not.toContainEqual(
      expect.objectContaining({ id: 'ui.shape' }),
    )
  })

  it('is used for everyone when locked, over a stored choice', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ items: [{ id: 'ui.shape', value: 'square' }] }),
    )
    const store = await storeWithBranding({ shape: 'pill', shapeLocked: true })
    expect(store.get('ui.shape')?.value).toBe('pill')
    expect(store.get('ui.shape')?.disabled).toBe(true)
  })

  it('gives way to default-user-settings.json, per property', async () => {
    overrides = [{ id: 'ui.shape', value: 'square' }]
    const store = await storeWithBranding({ shape: 'pill', shapeLocked: true })
    expect(store.get('ui.shape')?.value).toBe('square')
    expect(store.get('ui.shape')?.disabled).toBe(true)
  })

  it('is kept by restoring the defaults before the FEWS config loads', async () => {
    const { setBranding } = await importBranding()
    setBranding({ shape: 'pill' })
    const store = await createUserSettingsStore()
    store.restoreDefaults()
    await nextTick()
    expect(store.get('ui.shape')?.value).toBe('pill')
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(stored.items ?? []).not.toContainEqual(
      expect.objectContaining({ id: 'ui.shape' }),
    )
  })

  it('leaves the overrides alone without a branded shape', async () => {
    const { withBrandingOverrides } = await importBranding()
    const list = [{ id: 'ui.theme', value: 'dark' }]
    expect(withBrandingOverrides(list)).toBe(list)
  })
})

describe('branded preset', () => {
  it('is the default of the ui.preset user setting, next to the shape', async () => {
    const { setBranding } = await importBranding()
    setBranding({ shape: 'pill', preset: 'tempo', presetLocked: true })
    const store = await createUserSettingsStore()
    await store.initializeWithWebResources()
    expect(store.get('ui.preset')?.value).toBe('tempo')
    expect(store.get('ui.preset')?.disabled).toBe(true)
    expect(store.get('ui.shape')?.value).toBe('pill')
    expect(store.get('ui.shape')?.disabled).toBeUndefined()
  })
})
