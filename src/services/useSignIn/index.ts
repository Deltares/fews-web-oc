import { useI18n } from 'vue-i18n'
import { authenticationManager } from '@/services/authentication/AuthenticationManager.js'
import { useAlertsStore } from '@/stores/alerts'

/** Goes to the sign-in page, or tells why that does not work. Call in setup. */
export function useSignIn() {
  const { t } = useI18n()

  async function signIn(state: unknown): Promise<void> {
    try {
      await authenticationManager.userManager.signinRedirect({ state })
    } catch (error) {
      console.error('Sign-in failed to start:', error)
      showFailure()
    }
  }

  function showFailure() {
    // Browsers have no crypto.subtle, which signing in needs, on a page with
    // http, except on localhost
    const message = globalThis.isSecureContext
      ? t('auth.signInFailed')
      : t('auth.signInNeedsHttps')
    const store = useAlertsStore()
    // Once, also after several presses
    if (store.alerts.some((alert) => alert.message === message)) return
    store.addAlert({ type: 'error', message })
  }

  return { signIn }
}
