// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { expect, it, vi } from 'vite-plus/test'
import { createApp, type Ref } from 'vue'
import { provideHostRefreshContext } from '@deltares/fews-web-oc-composables'
import { runAppBootstrap } from '@/lib/startup/bootstrap'
import { useSystemTimeStore } from '@/stores/systemTime'

vi.mock('@/lib/startup/config-loader', () => ({
  loadApplicationConfig: async () => ({
    VITE_FEWS_WEBSERVICES_URL: 'https://fews.example',
  }),
}))
vi.mock('@/services/application-config', () => ({
  configManager: {
    authenticationIsEnabled: true,
    update: () => {},
    get: (key: string) =>
      key === 'VITE_FEWS_WEBSERVICES_URL' ? 'https://fews.example' : undefined,
    getWithDefault: (_: string, value: string) => value,
    getUserManagerSettings: () => ({}),
  },
}))
vi.mock('@/services/authentication/AuthenticationManager', () => ({
  authenticationManager: { init: async () => {} },
}))
vi.mock('@/router', () => ({ default: { install: () => {} } }))
vi.mock('@/plugins/i18n', () => ({
  i18n: { install: () => {}, global: { locale: { value: 'en' } } },
  setI18nLanguage: async () => {},
  loadWebResourcesTranslations: async () => {},
}))
vi.mock('@/plugins/moduleFederation', () => ({ default: {} }))
vi.mock('@weboc/module-federation', () => ({
  initializeModuleFederation: async () => undefined,
}))
vi.mock('@/lib/startup/resource-links', () => ({
  appendConfiguredHeadLinks: () => {},
  createHeadLink: () => {},
  resolveConfiguredResource: () => {},
}))
vi.mock('@/lib/startup/startup-error', async (original) => ({
  ...(await original<object>()),
  handleStartupError: (error: unknown) => {
    throw error
  },
}))
vi.mock('@deltares/fews-web-oc-composables', async (original) => ({
  ...(await original<object>()),
  provideHostRefreshContext: vi.fn(),
}))

const authority = vi.hoisted(() => ({ fails: false }))
vi.mock('@/services/system-time', () => ({
  systemTimeAuthority: {
    syncFromBackend: async () => {
      if (authority.fails) throw new Error('no answer')
      return { systemTime: new Date(), fetchedAtClientMs: Date.now() }
    },
    now: () => new Date(),
    hasAnchor: () => true,
  },
}))

it('gives micro frontends a tick, also when the time of FEWS fails', async () => {
  vi.useFakeTimers()
  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  document.body.innerHTML = '<div id="app"></div>'
  setActivePinia(createPinia())
  const app = createApp({ render: () => null })
  await runAppBootstrap(app)
  await vi.advanceTimersByTimeAsync(0)

  const context = vi.mocked(provideHostRefreshContext).mock.calls[0][0]
  const systemTick = context.systemTick as Ref<Date | undefined>
  const first = systemTick.value
  expect(first).toBeInstanceOf(Date)

  authority.fails = true
  await vi.advanceTimersByTimeAsync(60_000)
  expect(useSystemTimeStore().syncError).toBe('no answer')
  expect(systemTick.value!.getTime()).toBeGreaterThan(first!.getTime())

  app.unmount()
  vi.useRealTimers()
})
