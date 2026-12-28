import { onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import type { User } from 'oidc-client-ts'
import { authenticationManager } from '@/services/authentication/AuthenticationManager.js'
import { useSignIn } from '@/services/useSignIn'
import { configManager } from '@/services/application-config'
import {
  initialsFromUpperCaseName,
  initialsFromPreferredUserName,
} from '@/lib/auth/initials.ts'

/**
 * The signed in user, with sign in and sign out, for the account menu of the
 * app bar. Only with authentication enabled; call in setup.
 */
export function useAccount() {
  const hideUserIdentity =
    String(configManager.get('VITE_AUTH_HIDE_USER_IDENTITY')).toLowerCase() ===
    'true'
  const route = useRoute()
  const { signIn } = useSignIn()
  const initials = ref('')
  const name = ref('')
  const user = ref<User | null>(null)
  const requiresLogin = ref(true)

  function setUser() {
    authenticationManager.userManager
      .getUser()
      .then((response) => {
        user.value = response
      })
      .catch((err) => {
        console.error({ err })
      })
  }

  authenticationManager.userManager.events.addUserLoaded(() => {
    requiresLogin.value = false
    setUser()
  })

  onMounted((): void => {
    setUser()
  })

  watch(user, () => {
    if (user.value === null) {
      requiresLogin.value = true
    } else {
      requiresLogin.value = false
      name.value = ''
      initials.value = ''
      if (user.value.profile?.name !== undefined) {
        name.value = user.value.profile.name
        initials.value = initialsFromUpperCaseName(user.value.profile.name)
      } else if (user.value.profile?.preferred_username !== undefined) {
        name.value = user.value.profile.preferred_username
        initials.value = initialsFromPreferredUserName(
          user.value.profile.preferred_username,
        )
      }
    }
  })

  function login(): Promise<void> {
    return signIn(encodeURIComponent(route.fullPath))
  }

  function logout(): void {
    requiresLogin.value = true
    authenticationManager.userManager.signoutRedirect({ state: '/login' })
  }

  return { hideUserIdentity, initials, name, requiresLogin, login, logout }
}
