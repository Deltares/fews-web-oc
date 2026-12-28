// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { createApp, defineComponent, ref, type App } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import LoginView from '@/views/auth/LoginView.vue'
import { useAlertsStore } from '@/stores/alerts'

const auth = vi.hoisted(() => ({ signinRedirect: vi.fn() }))

vi.mock('@/services/authentication/AuthenticationManager.js', () => ({
  authenticationManager: {
    userManager: { signinRedirect: auth.signinRedirect },
  },
}))
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: { redirect: 'topology%2Fnode' } }),
}))
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('@/services/useBranding', () => ({
  useBranding: () => ({
    appName: ref('Web OC'),
    logo: ref(undefined),
    loginBackground: ref(undefined),
  }),
}))
vi.mock('@/components/ui/button/UiButton.vue', () => ({
  default: defineComponent({ template: '<button><slot /></button>' }),
}))

let app: App | undefined
let container: HTMLDivElement

beforeEach(() => {
  setActivePinia(createPinia())
  vi.spyOn(console, 'error').mockImplementation(() => {})
  auth.signinRedirect.mockReset()
  container = document.createElement('div')
  app = createApp(LoginView)
  app.mount(container)
})

afterEach(() => {
  app?.unmount()
  vi.restoreAllMocks()
})

it('goes back to the page that asked to sign in', () => {
  auth.signinRedirect.mockResolvedValue(undefined)
  container.querySelector('button')?.click()

  expect(auth.signinRedirect).toHaveBeenCalledWith({
    state: 'topology%2Fnode',
  })
})

it('tells that signing in does not start', async () => {
  auth.signinRedirect.mockRejectedValue(new Error('Failed to fetch'))
  container.querySelector('button')?.click()

  await vi.waitFor(() => expect(useAlertsStore().alerts).toHaveLength(1))
})
