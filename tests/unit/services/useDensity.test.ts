// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import { createApp, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { mockMediaQueries } from './mockMediaQueries'

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
}))

const STORAGE_KEY = 'weboc-user-settings-v1.0.0'
const COARSE = '(pointer: coarse)'

/** Fresh modules, so the shared density state does not leak between tests. */
async function importDensity() {
  vi.resetModules()
  return import('@/services/useDensity')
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
  delete document.documentElement.dataset.density
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useDensity', () => {
  it('is compact for a mouse when set to auto', async () => {
    mockMediaQueries({ [COARSE]: false })
    const { useDensity } = await importDensity()
    const density = useDensity()

    expect(density.setting.value).toBe('auto')
    expect(density.name.value).toBe('compact')
    expect(density.isTouch.value).toBe(false)
  })

  it('is touch for a coarse pointer when set to auto', async () => {
    mockMediaQueries({ [COARSE]: true })
    const { useDensity } = await importDensity()
    const density = useDensity()

    expect(density.name.value).toBe('touch')
    expect(density.isTouch.value).toBe(true)
  })

  it('follows changes of the pointer', async () => {
    const media = mockMediaQueries({ [COARSE]: false })
    const { useDensity } = await importDensity()
    const density = useDensity()
    expect(density.name.value).toBe('compact')

    media.change(COARSE, true)
    expect(density.name.value).toBe('touch')
    media.change(COARSE, false)
    expect(density.name.value).toBe('compact')
  })

  it.each(['compact', 'comfortable', 'touch'] as const)(
    'ignores the pointer when set to %s',
    async (setting) => {
      const media = mockMediaQueries({ [COARSE]: true })
      const { useDensity } = await importDensity()
      const density = useDensity()

      density.setSetting(setting)
      expect(density.name.value).toBe(setting)
      media.change(COARSE, false)
      expect(density.name.value).toBe(setting)
    },
  )

  it.each(['cozy', '', null, undefined, 42])(
    'falls back to auto for %j',
    async (value) => {
      mockMediaQueries({ [COARSE]: true })
      const { useDensity } = await importDensity()
      const density = useDensity()

      density.setSetting('compact')
      density.setSetting(value)
      expect(density.setting.value).toBe('auto')
      expect(density.name.value).toBe('touch')
    },
  )
})

describe('syncDensity', () => {
  it('shows the density on <html>, also after a change', async () => {
    const media = mockMediaQueries({ [COARSE]: false })
    const { syncDensity, useDensity } = await importDensity()
    const html = document.documentElement

    const stop = syncDensity()
    expect(html.dataset.density).toBe('compact')

    media.change(COARSE, true)
    await nextTick()
    expect(html.dataset.density).toBe('touch')

    useDensity().setSetting('comfortable')
    await nextTick()
    expect(html.dataset.density).toBe('comfortable')

    stop()
    useDensity().setSetting('compact')
    await nextTick()
    expect(html.dataset.density).toBe('comfortable')
  })
})

describe('useDensityFromUserSettings', () => {
  it('defaults to auto', async () => {
    mockMediaQueries({ [COARSE]: true })
    const { useDensity } = await importDensity()
    const { useDensityFromUserSettings, DENSITY_SETTING_ID } =
      await import('@/services/useDensity/userSettings')
    const store = await createUserSettingsStore()
    useDensityFromUserSettings()

    expect(store.get(DENSITY_SETTING_ID)?.value).toBe('auto')
    expect(useDensity().name.value).toBe('touch')
  })

  it('uses the ui.density user setting and stores the choice', async () => {
    mockMediaQueries({ [COARSE]: false })
    const { useDensity } = await importDensity()
    const { useDensityFromUserSettings } =
      await import('@/services/useDensity/userSettings')
    const store = await createUserSettingsStore()
    useDensityFromUserSettings()
    const density = useDensity()
    expect(density.name.value).toBe('compact')

    const setting = store.get('ui.density')!
    store.add({ ...setting, value: 'comfortable' } as typeof setting)
    await nextTick()

    expect(density.setting.value).toBe('comfortable')
    expect(density.name.value).toBe('comfortable')
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(stored.items).toContainEqual({
      id: 'ui.density',
      value: 'comfortable',
    })
  })

  it('restores the stored choice on the next visit', async () => {
    mockMediaQueries({ [COARSE]: false })
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ items: [{ id: 'ui.density', value: 'touch' }] }),
    )
    const { useDensity } = await importDensity()
    const { useDensityFromUserSettings } =
      await import('@/services/useDensity/userSettings')
    await createUserSettingsStore()
    useDensityFromUserSettings()

    expect(useDensity().name.value).toBe('touch')
  })

  it('falls back to auto for an unknown stored value', async () => {
    mockMediaQueries({ [COARSE]: false })
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ items: [{ id: 'ui.density', value: 'tiny' }] }),
    )
    const { useDensity } = await importDensity()
    const { useDensityFromUserSettings } =
      await import('@/services/useDensity/userSettings')
    await createUserSettingsStore()
    useDensityFromUserSettings()

    expect(useDensity().setting.value).toBe('auto')
    expect(useDensity().name.value).toBe('compact')
  })
})
