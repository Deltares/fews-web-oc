// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import { createApp, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
}))

const STORAGE_KEY = 'weboc-user-settings-v1.0.0'

/** A `prefers-color-scheme: dark` media query the test can change. */
function mockSystemPreference(dark: boolean) {
  const listeners = new Set<(event: { matches: boolean }) => void>()
  const query = {
    matches: dark,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (
      _: string,
      listener: (e: { matches: boolean }) => void,
    ) => listeners.add(listener),
    removeEventListener: (
      _: string,
      listener: (e: { matches: boolean }) => void,
    ) => listeners.delete(listener),
  }
  vi.stubGlobal(
    'matchMedia',
    vi.fn((media: string) =>
      media === query.media
        ? query
        : { ...query, media, matches: false, addEventListener() {} },
    ),
  )
  return {
    change(nextDark: boolean) {
      query.matches = nextDark
      for (const listener of listeners) listener({ matches: nextDark })
    },
  }
}

/** A fresh theme module, so its shared state does not leak between tests. */
async function importTheme() {
  vi.resetModules()
  return import('@/services/useTheme')
}

function createUserSettingsStore() {
  return import('@/stores/userSettings').then(({ useUserSettingsStore }) => {
    const pinia = createPinia()
    pinia.use(piniaPluginPersistedstate)
    // Pinia only applies plugins once installed in an app.
    createApp({}).use(pinia)
    setActivePinia(pinia)
    return useUserSettingsStore()
  })
}

beforeEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
  document.documentElement.classList.remove('dark')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useTheme', () => {
  it('follows the system preference when set to auto', async () => {
    mockSystemPreference(true)
    const { useTheme } = await importTheme()
    const theme = useTheme()

    expect(theme.setting.value).toBe('auto')
    expect(theme.name.value).toBe('dark')
    expect(theme.isDark.value).toBe(true)
  })

  it('follows changes of the system preference', async () => {
    const system = mockSystemPreference(false)
    const { useTheme } = await importTheme()
    const theme = useTheme()
    expect(theme.name.value).toBe('light')

    system.change(true)
    expect(theme.name.value).toBe('dark')
    system.change(false)
    expect(theme.name.value).toBe('light')
  })

  it('ignores the system preference when set to light or dark', async () => {
    const system = mockSystemPreference(true)
    const { useTheme } = await importTheme()
    const theme = useTheme()

    theme.setSetting('light')
    expect(theme.name.value).toBe('light')
    system.change(false)
    theme.setSetting('dark')
    expect(theme.name.value).toBe('dark')
  })

  it('falls back to auto for unknown settings', async () => {
    mockSystemPreference(true)
    const { useTheme } = await importTheme()
    const theme = useTheme()

    theme.setSetting('light')
    theme.setSetting('sepia')
    expect(theme.setting.value).toBe('auto')
    expect(theme.name.value).toBe('dark')
  })

  it('is shared with useDark', async () => {
    mockSystemPreference(false)
    const { useTheme } = await importTheme()
    const { useDark } = await import('@/services/useDark')
    const isDark = useDark()

    expect(isDark.value).toBe(false)
    useTheme().setSetting('dark')
    expect(isDark.value).toBe(true)
  })
})

describe('syncTheme', () => {
  it('shows the theme on <html> and in Vuetify, also after a change', async () => {
    const system = mockSystemPreference(false)
    const { syncTheme } = await importTheme()
    const vuetify = { change: vi.fn() }
    const html = document.documentElement

    const stop = syncTheme([vuetify])
    expect(html.dataset.theme).toBe('light')
    expect(html.classList.contains('dark')).toBe(false)
    expect(vuetify.change).toHaveBeenLastCalledWith('light')

    system.change(true)
    await nextTick()
    expect(html.dataset.theme).toBe('dark')
    expect(html.classList.contains('dark')).toBe(true)
    expect(vuetify.change).toHaveBeenLastCalledWith('dark')

    stop()
    system.change(false)
    await nextTick()
    expect(html.dataset.theme).toBe('dark')
  })
})

describe('useThemeFromUserSettings', () => {
  it('uses the ui.theme user setting and stores the choice', async () => {
    mockSystemPreference(false)
    const { useTheme } = await importTheme()
    const { useThemeFromUserSettings } =
      await import('@/services/useTheme/userSettings')
    const store = await createUserSettingsStore()
    useThemeFromUserSettings()
    const theme = useTheme()
    expect(theme.name.value).toBe('light')

    const setting = store.get('ui.theme')!
    store.add({ ...setting, value: 'dark' } as typeof setting)
    await nextTick()

    expect(theme.setting.value).toBe('dark')
    expect(theme.name.value).toBe('dark')
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(stored.items).toContainEqual({ id: 'ui.theme', value: 'dark' })
  })

  it('restores the stored choice on the next visit', async () => {
    mockSystemPreference(false)
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ items: [{ id: 'ui.theme', value: 'dark' }] }),
    )
    const { useTheme } = await importTheme()
    const { useThemeFromUserSettings } =
      await import('@/services/useTheme/userSettings')
    await createUserSettingsStore()
    useThemeFromUserSettings()

    expect(useTheme().name.value).toBe('dark')
  })
})
