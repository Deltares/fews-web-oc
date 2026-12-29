// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import { createApp, h, nextTick, type App } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
}))

const STORAGE_KEY = 'weboc-user-settings-v1.0.0'

let app: App | undefined

/** The button in a WebOC that was just opened, so without shared state */
async function openWebOc(theme: 'light' | 'dark' = 'dark') {
  vi.resetModules()
  const { i18n } = await import('@/plugins/i18n')
  const { useTheme } = await import('@/services/useTheme')
  const { usePaperDimming } = await import('@/services/useDocumentPaper')
  const { useDocumentDimmingFromUserSettings } =
    await import('@/services/useDocumentPaper/userSettings')
  const { useUserSettingsStore } = await import('@/stores/userSettings')
  const { default: OriginalPaperButton } =
    await import('@/components/general/OriginalPaperButton.vue')
  useTheme().setSetting(theme)

  const pinia = createPinia()
  pinia.use(piniaPluginPersistedstate)
  let dimming!: ReturnType<typeof usePaperDimming>
  const root = document.body.appendChild(document.createElement('div'))
  app = createApp({
    setup() {
      useDocumentDimmingFromUserSettings()
      dimming = usePaperDimming()
      return () => h(OriginalPaperButton)
    },
  })
  app.use(pinia).use(i18n)
  setActivePinia(pinia)
  app.mount(root)
  return {
    dimming,
    settings: useUserSettingsStore(),
    button: () => root.querySelector('button'),
  }
}

beforeEach(() => localStorage.clear())
afterEach(() => {
  app?.unmount()
  document.body.replaceChildren()
})

describe('dimming of white documents', () => {
  it('is on in the dark theme by default, but not in print', async () => {
    const { dimming } = await openWebOc()
    expect(dimming.dimmedClass.value).toBe('tw:not-print:brightness-80')
  })

  it('is off in the light theme', async () => {
    const { dimming } = await openWebOc('light')
    expect(dimming.canDim.value).toBe(false)
    expect(dimming.dimmedClass.value).toBeUndefined()
  })

  it('remembers that the user wants the original paper', async () => {
    const first = await openWebOc()
    expect(first.button()?.getAttribute('aria-pressed')).toBe('false')
    first.button()!.click()
    await nextTick()
    expect(first.button()?.getAttribute('aria-pressed')).toBe('true')
    expect(first.dimming.dimmedClass.value).toBeUndefined()
    // There is still something to dim, so the button stays
    expect(first.dimming.canDim.value).toBe(true)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({
      items: [{ id: 'ui.dimDocuments', value: false }],
    })
    app?.unmount()

    const second = await openWebOc()
    expect(second.button()?.getAttribute('aria-pressed')).toBe('true')
    expect(second.dimming.dimmedClass.value).toBeUndefined()
  })

  it('has no button when the FEWS config decides', async () => {
    const { settings, button } = await openWebOc()
    const item = settings.get('ui.dimDocuments')!
    settings.items = settings.items.map((other) =>
      other.id === item.id ? { ...other, disabled: true } : other,
    )
    await nextTick()
    expect(button()).toBeNull()
  })
})
