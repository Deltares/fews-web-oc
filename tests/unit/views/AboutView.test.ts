// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import { createApp, effectScope, nextTick, type App } from 'vue'
import { createI18n } from 'vue-i18n'

import en from '@/locales/en.json'
import { configManager } from '@/services/application-config'
import { setBranding } from '@/services/useBranding'
import { usePageMetadata } from '@/services/usePageMetadata'
import { useConfigStore } from '@/stores/config'
import AboutView from '@/views/AboutView.vue'

vi.mock('@deltares/fews-pi-requests', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  PiWebserviceProvider: class {
    getVersion = () => Promise.resolve({ version: {} })
  },
}))

let app: App
let container: HTMLElement
const scope = effectScope()

beforeEach(() => {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: 'https://example.test/FewsWebServices',
    VITE_APP_NAME: 'Name of the environment',
  })
  const pinia = createPinia()
  setActivePinia(pinia)
  container = document.createElement('div')
  app = createApp(AboutView)
  app.use(pinia)
  app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
  app.mount(container)
})

afterEach(() => {
  app.unmount()
  scope.stop()
  setBranding(undefined)
})

it('has the same name of the app as the browser tab', async () => {
  const store = useConfigStore()
  scope.run(() => usePageMetadata(() => store.general))
  const expectName = async (name: string) => {
    await nextTick()
    expect(document.title).toBe(name)
    expect(container.textContent?.trim().startsWith(name)).toBe(true)
  }

  await expectName('Name of the environment')
  store.setGeneral({ title: 'Name of the config' })
  await expectName('Name of the config')
  setBranding({ appName: 'Name of the brand' })
  await expectName('Name of the brand')
})
