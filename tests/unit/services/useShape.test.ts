// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import { createApp, nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
}))

const STORAGE_KEY = 'weboc-user-settings-v1.0.0'

/** Fresh modules, so the shared shape state does not leak between tests. */
async function importShape() {
  vi.resetModules()
  return import('@/services/useShape')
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
  delete document.documentElement.dataset.shape
})

describe('useShape', () => {
  it('is rounded by default', async () => {
    const { useShape, DEFAULT_SHAPE } = await importShape()
    expect(DEFAULT_SHAPE).toBe('rounded')
    expect(useShape().name.value).toBe('rounded')
  })

  it.each(['square', 'rounded', 'pill'] as const)(
    'can be set to %s',
    async (shape) => {
      const { useShape } = await importShape()
      useShape().setShape(shape)
      expect(useShape().name.value).toBe(shape)
    },
  )

  it.each(['round', '', null, undefined, 0])(
    'falls back to rounded for %j',
    async (value) => {
      const { useShape, setShape } = await importShape()
      setShape('pill')
      setShape(value)
      expect(useShape().name.value).toBe('rounded')
    },
  )
})

describe('syncShape', () => {
  it('shows the shape on <html>, also after a change', async () => {
    const { syncShape, setShape } = await importShape()
    const html = document.documentElement

    const stop = syncShape()
    expect(html.dataset.shape).toBe('rounded')

    setShape('square')
    await nextTick()
    expect(html.dataset.shape).toBe('square')

    stop()
    setShape('pill')
    await nextTick()
    expect(html.dataset.shape).toBe('square')
  })

  it('can show the shape on another element', async () => {
    const { syncShape, setShape } = await importShape()
    const element = document.createElement('div')
    setShape('pill')
    const stop = syncShape(element)
    expect(element.dataset.shape).toBe('pill')
    expect(document.documentElement.dataset.shape).toBeUndefined()
    stop()
  })
})

describe('useShapeFromUserSettings', () => {
  it('defaults to rounded', async () => {
    const { useShape } = await importShape()
    const { useShapeFromUserSettings, SHAPE_SETTING_ID } =
      await import('@/services/useShape/userSettings')
    const store = await createUserSettingsStore()
    useShapeFromUserSettings()

    expect(store.get(SHAPE_SETTING_ID)?.value).toBe('rounded')
    expect(useShape().name.value).toBe('rounded')
  })

  it('uses the ui.shape user setting and stores the choice', async () => {
    const { useShape } = await importShape()
    const { useShapeFromUserSettings } =
      await import('@/services/useShape/userSettings')
    const store = await createUserSettingsStore()
    useShapeFromUserSettings()

    const setting = store.get('ui.shape')!
    store.add({ ...setting, value: 'pill' } as typeof setting)
    await nextTick()

    expect(useShape().name.value).toBe('pill')
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(stored.items).toContainEqual({ id: 'ui.shape', value: 'pill' })
  })

  it('restores the stored choice on the next visit', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ items: [{ id: 'ui.shape', value: 'square' }] }),
    )
    const { useShape } = await importShape()
    const { useShapeFromUserSettings } =
      await import('@/services/useShape/userSettings')
    await createUserSettingsStore()
    useShapeFromUserSettings()

    expect(useShape().name.value).toBe('square')
  })

  it('falls back to rounded for an unknown stored value', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ items: [{ id: 'ui.shape', value: 'oval' }] }),
    )
    const { useShape } = await importShape()
    const { useShapeFromUserSettings } =
      await import('@/services/useShape/userSettings')
    await createUserSettingsStore()
    useShapeFromUserSettings()

    expect(useShape().name.value).toBe('rounded')
  })
})
