import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { useSignIn } from '@/services/useSignIn'
import { useAlertsStore } from '@/stores/alerts'

const auth = vi.hoisted(() => ({ signinRedirect: vi.fn() }))

vi.mock('@/services/authentication/AuthenticationManager.js', () => ({
  authenticationManager: {
    userManager: { signinRedirect: auth.signinRedirect },
  },
}))
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))

const messages = () => useAlertsStore().alerts.map(({ message }) => message)

describe('useSignIn', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(console, 'error').mockImplementation(() => {})
    auth.signinRedirect.mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('passes the state and tells nothing when it works', async () => {
    auth.signinRedirect.mockResolvedValue(undefined)
    await useSignIn().signIn('/map')

    expect(auth.signinRedirect).toHaveBeenCalledWith({ state: '/map' })
    expect(messages()).toEqual([])
  })

  it('tells once that the address is not secure', async () => {
    vi.stubGlobal('isSecureContext', false)
    auth.signinRedirect.mockRejectedValue(new Error('Crypto.subtle'))
    const { signIn } = useSignIn()
    await signIn('/')
    await signIn('/')

    expect(messages()).toEqual(['auth.signInNeedsHttps'])
  })

  it('tells that signing in failed on a secure address', async () => {
    vi.stubGlobal('isSecureContext', true)
    auth.signinRedirect.mockRejectedValue(new Error('Failed to fetch'))
    await useSignIn().signIn('/')

    expect(messages()).toEqual(['auth.signInFailed'])
  })
})
