// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import { createApp, nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
}))

const STORAGE_KEY = 'weboc-user-settings-v1.0.0'

/** Fresh modules, so the shared preset state does not leak between tests. */
async function importPreset() {
  vi.resetModules()
  return import('@/services/usePreset')
}

async function createUserSettingsStore() {
  const { useUserSettingsStore } = await import('@/stores/userSettings')
  const pinia = createPinia()
  pinia.use(piniaPluginPersistedstate)
  createApp({}).use(pinia)
  setActivePinia(pinia)
  return useUserSettingsStore()
}

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.preset
  document.getElementById('weboc-preset-tokens')?.remove()
})

describe('usePreset', () => {
  it('is material with a compact mouse density by default', async () => {
    const { usePreset } = await importPreset()
    expect(usePreset().name.value).toBe('material')
    expect(usePreset().density.value).toBe('compact')
  })

  it('has the density of the preset', async () => {
    const { usePreset, setPreset } = await importPreset()
    setPreset('material3')
    expect(usePreset().name.value).toBe('material3')
    expect(usePreset().density.value).toBe('comfortable')
  })

  it.each(['tempo2', '', null, undefined])(
    'falls back to material for %j',
    async (value) => {
      const { usePreset, setPreset } = await importPreset()
      setPreset('fluent')
      setPreset(value)
      expect(usePreset().name.value).toBe('material')
    },
  )

  it('sets the density of auto for a mouse', async () => {
    const { setPreset } = await importPreset()
    const { useDensity } = await import('@/services/useDensity')
    expect(useDensity().name.value).toBe('compact')
    setPreset('high-contrast')
    expect(useDensity().name.value).toBe('comfortable')
  })
})

describe('syncPreset', () => {
  it('adds the preset tokens once and shows the preset on <html>', async () => {
    const { syncPreset, setPreset } = await importPreset()
    const html = document.documentElement

    const stop = syncPreset()
    syncPreset()()
    expect(html.dataset.preset).toBe('material')
    expect(document.querySelectorAll('#weboc-preset-tokens')).toHaveLength(1)

    setPreset('tempo')
    await nextTick()
    expect(html.dataset.preset).toBe('tempo')
    stop()
  })
})

describe('presetsCss', () => {
  it('scopes every preset but material to its data-preset', async () => {
    const { presetsCss, PRESET_NAMES } = await importPreset()
    const css = presetsCss()
    expect(css.startsWith('@layer theme.preset {')).toBe(true)
    for (const name of PRESET_NAMES.filter((n) => n !== 'material')) {
      expect(css).toContain(`@scope ([data-preset='${name}'])`)
    }
    expect(css).not.toContain("[data-preset='material']")
  })

  it('bridges the colours to Vuetify per theme', async () => {
    const { presetCss } = await importPreset()
    const css = presetCss('test', {
      density: 'compact',
      font: 'Inter',
      tokens: { 'preset-radius-control': '6px' },
      light: { brand: '#0369a1', border: '#e5e5e5', surface: 'white' },
      dark: { brand: '#38bdf8' },
    })
    expect(css).toBe(
      "  @scope ([data-preset='test']) {\n" +
        '    :scope {\n' +
        '      --ui-preset-radius-control: 6px;\n' +
        '      --font-family: Inter;\n' +
        '      --v-font-body: Inter;\n' +
        '    }\n' +
        "    :scope, :is([data-theme='light'], .v-theme--light) {\n" +
        '      --ui-brand: #0369a1;\n' +
        '      --ui-border: #e5e5e5;\n' +
        '      --ui-surface: white;\n' +
        '      --v-theme-primary: 3,105,161;\n' +
        '      --v-theme-border-color: 229,229,229;\n' +
        '      --v-border-opacity: 1;\n' +
        '    }\n' +
        "    :scope:is([data-theme='dark'], .v-theme--dark), :is([data-theme='dark'], .v-theme--dark) {\n" +
        '      --ui-brand: #38bdf8;\n' +
        '      --v-theme-primary: 56,189,248;\n' +
        '    }\n' +
        '  }\n',
    )
  })
})

describe('usePresetFromUserSettings', () => {
  it('uses the ui.preset user setting and stores the choice', async () => {
    const { usePreset } = await importPreset()
    const { usePresetFromUserSettings, PRESET_SETTING_ID } =
      await import('@/services/usePreset/userSettings')
    const store = await createUserSettingsStore()
    usePresetFromUserSettings()
    expect(store.get(PRESET_SETTING_ID)?.value).toBe('material')

    const setting = store.get(PRESET_SETTING_ID)!
    store.add({ ...setting, value: 'flat' } as typeof setting)
    await nextTick()

    expect(usePreset().name.value).toBe('flat')
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(stored.items).toContainEqual({ id: 'ui.preset', value: 'flat' })
  })
})
