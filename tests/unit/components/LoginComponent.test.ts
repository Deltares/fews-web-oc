// @vitest-environment jsdom
import { createApp, defineComponent, nextTick, type App } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LoginComponent from '@/views/auth/LoginComponent.vue'
import { configManager } from '@/services/application-config'

const auth = vi.hoisted(() => ({
  getUser: vi.fn(),
  signinRedirect: vi.fn(),
  signoutRedirect: vi.fn(),
  addUserLoaded: vi.fn(),
}))

vi.mock('@/services/authentication/AuthenticationManager.js', () => ({
  authenticationManager: {
    userManager: {
      getUser: auth.getUser,
      signinRedirect: auth.signinRedirect,
      signoutRedirect: auth.signoutRedirect,
      events: { addUserLoaded: auth.addUserLoaded },
    },
  },
}))
vi.mock('vue-router', () => ({
  useRoute: () => ({ fullPath: '/test' }),
}))
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('vuetify/lib/components/VBtn/index.mjs', () => ({
  VBtn: defineComponent({ template: '<button><slot /></button>' }),
}))
vi.mock('vuetify/lib/components/VIcon/index.mjs', () => ({
  VIcon: defineComponent({
    props: ['icon'],
    template: '<i :data-icon="icon" />',
  }),
}))
vi.mock('vuetify/lib/components/VMenu/index.mjs', () => ({
  VMenu: defineComponent({
    template: '<div><slot name="activator" :props="{}" /><slot /></div>',
  }),
}))
vi.mock('vuetify/lib/components/VList/index.mjs', () => ({
  VList: defineComponent({ template: '<div><slot /></div>' }),
  VListItem: defineComponent({ template: '<div><slot /></div>' }),
  VListItemTitle: defineComponent({ template: '<span><slot /></span>' }),
}))

describe('LoginComponent', () => {
  let app: App | undefined
  let container: HTMLDivElement

  async function mount(profile: Record<string, string> | null) {
    auth.getUser.mockResolvedValue(profile === null ? null : { profile })
    app = createApp(LoginComponent)
    app.mount(container)
    await Promise.resolve()
    await nextTick()
  }

  beforeEach(() => {
    container = document.createElement('div')
    configManager._config = {} as typeof configManager._config
    vi.clearAllMocks()
    vi.stubEnv('VITE_AUTH_HIDE_USER_IDENTITY', '')
  })

  afterEach(() => {
    app?.unmount()
    app = undefined
    configManager._config = {} as typeof configManager._config
    vi.unstubAllEnvs()
  })

  it('displays the name and initials by default', async () => {
    await mount({ name: 'Jane Doe', preferred_username: 'jane.doe' })

    expect(container.querySelector('button')?.textContent?.trim()).toBe('JD')
    expect(container.textContent).toContain('Jane Doe')
    expect(container.textContent).toContain('auth.signOut')
  })

  it('uses the preferred username when the name is absent', async () => {
    await mount({ preferred_username: 'jane.doe' })

    expect(container.querySelector('button')?.textContent?.trim()).toBe('jd')
    expect(container.textContent).toContain('jane.doe')
  })

  it.each([true, 'true', 'TRUE'])(
    'hides identity and retains sign out when configured as %s',
    async (value) => {
      configManager.update({ VITE_AUTH_HIDE_USER_IDENTITY: value })
      await mount({ name: 'Jane Doe', preferred_username: 'jane.doe' })

      expect(container.textContent).not.toContain('Jane Doe')
      expect(container.textContent).not.toContain('JD')
      expect(
        container.querySelector('[data-icon="mdi-account"]'),
      ).not.toBeNull()
      expect(
        container.querySelector('button')?.getAttribute('aria-label'),
      ).toBe('auth.accountMenu')
      const signOut = container.querySelector('span')
      expect(signOut?.textContent).toBe('auth.signOut')
      signOut?.click()
      expect(auth.signoutRedirect).toHaveBeenCalledWith({ state: '/login' })
    },
  )

  it('accepts the environment setting', async () => {
    vi.stubEnv('VITE_AUTH_HIDE_USER_IDENTITY', 'true')
    await mount({ name: 'Jane Doe' })

    expect(container.textContent).not.toContain('Jane Doe')
    expect(container.querySelector('[data-icon="mdi-account"]')).not.toBeNull()
  })

  it('uses an account icon when identity claims are missing', async () => {
    await mount({})

    expect(container.querySelector('[data-icon="mdi-account"]')).not.toBeNull()
    expect(container.textContent).toContain('auth.signOut')
  })

  it('retains the sign-in action when there is no user', async () => {
    await mount(null)

    expect(container.textContent).toContain('Sign in')
    container.querySelector('button')?.click()
    expect(auth.signinRedirect).toHaveBeenCalledWith({ state: '%2Ftest' })
  })
})
