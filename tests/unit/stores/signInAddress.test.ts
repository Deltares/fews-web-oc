// @vitest-environment jsdom
/** An address with a period and a time survives signing in */
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { useConfigStore } from '@/stores/config'
import { AuthenticationManager } from '@/services/authentication/AuthenticationManager'

const auth = vi.hoisted(() => ({
  user: null as object | null,
  state: undefined as unknown,
}))

const empty = vi.hoisted(() => () => ({ default: {} }))
vi.mock('@/views/AboutView.vue', empty)
vi.mock('@/views/auth/LoginView.vue', empty)
vi.mock('@/views/auth/Callback.vue', empty)
vi.mock('@/views/auth/Logout.vue', empty)
vi.mock('@/views/auth/Silent.vue', empty)
vi.mock('@/views/HtmlDisplayView.vue', empty)
vi.mock('@/services/application-config', () => ({
  configManager: { authenticationIsEnabled: true },
}))
vi.mock(
  '@/services/authentication/AuthenticationManager',
  async (original) => ({
    ...(await original<object>()),
    authenticationManager: {
      userManager: {
        getUser: async () => auth.user,
        signinRedirectCallback: async () => {
          auth.user = {}
          return { state: auth.state }
        },
      },
    },
  }),
)
vi.mock('@/services/useCustomStyleSheet/index.ts', () => ({
  loadCustomStyleSheet: vi.fn(),
}))

const query = {
  period: '2026-05-03T00:00+01:00/2026-05-23T00:00+01:00',
  time: '2026-05-04T00:00:00.000Z',
  note: '50% & more + 1',
}

/** A new load of the app, as after going to the sign-in page and back */
async function loadApp() {
  vi.resetModules()
  setActivePinia(createPinia())
  const store = useConfigStore()
  vi.spyOn(store, 'setFewsConfig').mockResolvedValue(undefined)
  store.addComponent({
    id: 'manual',
    type: 'HtmlDisplay',
    title: 'Manual',
    path: 'manual',
    url: 'manual.html',
    icon: '',
    iconId: '',
    showInNavigationMenu: true,
  })
  const { default: router } = await import('@/router')
  return router
}

beforeEach(() => {
  auth.user = null
  auth.state = undefined
})

async function signIn() {
  const router = await loadApp()
  await router.push('/auth/callback?code=1')
  return router.currentRoute.value
}

describe('the address after signing in', () => {
  it('is the one that was opened', async () => {
    const router = await loadApp()
    const { fullPath } = router.resolve({ path: '/resources/manual', query })
    await router.push(fullPath)
    expect(router.currentRoute.value.name).toBe('Login')
    // As the login page does
    auth.state = router.currentRoute.value.query.redirect

    const route = await signIn()
    expect(route.path).toBe('/resources/manual')
    expect(route.query).toEqual(query)
  })

  it('is the one of the account menu', async () => {
    const router = await loadApp()
    auth.state = encodeURIComponent(
      router.resolve({ path: '/resources/manual', query }).fullPath,
    )
    expect((await signIn()).query).toEqual(query)
  })

  it('is the one where the session ended', async () => {
    const router = await loadApp()
    const { fullPath } = router.resolve({ path: '/resources/manual', query })
    const location = {
      pathname: '/resources/manual',
      search: fullPath.slice(fullPath.indexOf('?')),
      hash: '',
      href: '',
    }
    vi.stubGlobal('window', { location })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const manager = new AuthenticationManager()
    // Initialised with a user of whom the session has ended
    Object.assign(manager, {
      userReady: Promise.resolve(),
      user: { expired: true },
      userManager: {
        signinSilent: async () => {
          throw new Error('No session')
        },
        removeUser: async () => {},
      },
    })
    await manager.getUser()
    vi.unstubAllGlobals()

    // The login page, which reads its query
    await router.push(location.href)
    expect(router.currentRoute.value.name).toBe('Login')
    auth.state = router.currentRoute.value.query.redirect
    const route = await signIn()
    expect(route.path).toBe('/resources/manual')
    expect(route.query).toEqual(query)
  })
})
