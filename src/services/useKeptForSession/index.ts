import type { User } from 'oidc-client-ts'
import { onScopeDispose, readonly, ref, watch, type Ref } from 'vue'

import { configManager } from '@/services/application-config'
import { authenticationManager } from '@/services/authentication/AuthenticationManager'

/**
 * Something of the user that stays after a reload of the tab. One host can
 * serve several Web OCs, so each address and web service has its own. It is
 * gone after a sign-out, and another user never gets it. It waits for the same
 * user when the session expires.
 *
 * @param read makes a valid value of what was stored, or of nothing.
 * @returns the value, and whether it is in use: with a sign-in it is empty
 *   until the user is known.
 */
export function useKeptForSession<T>(
  name: string,
  read: (stored: unknown) => T,
): { value: Ref<T>; isReady: Readonly<Ref<boolean>> } {
  const server = configManager.get('VITE_FEWS_WEBSERVICES_URL')
  const key = `weboc-${name}-v1:${import.meta.env.BASE_URL}|${server}`
  const value = ref(read(undefined)) as Ref<T>
  const isReady = ref(false)
  let owner: string | undefined

  function start(userId?: string): void {
    if (isReady.value && owner === userId) return
    owner = userId
    value.value = read(load(key, userId))
    isReady.value = true
  }

  function stop(): void {
    isReady.value = false
    value.value = read(undefined)
    if (!authenticationManager.isSessionExpired) sessionStorage.removeItem(key)
  }

  watch(
    value,
    (current) => {
      if (!isReady.value) return
      try {
        sessionStorage.setItem(key, JSON.stringify({ owner, value: current }))
      } catch (error) {
        // Without room it is only gone after a reload
        console.warn(`Failed to keep ${name}.`, error)
      }
    },
    { deep: true },
  )

  // Without a sign-in there is no user manager
  const manager = authenticationManager.userManager
  if (!manager) {
    start()
    return { value, isReady: readonly(isReady) }
  }

  const onUser = (user: User | null) => {
    if (user) start(user.profile.sub)
  }
  manager.events.addUserLoaded(onUser)
  // A sign-out, or a session that has expired
  manager.events.addUserUnloaded(stop)
  onScopeDispose(() => {
    manager.events.removeUserLoaded(onUser)
    manager.events.removeUserUnloaded(stop)
  })
  manager.getUser().then(onUser, console.error)

  return { value, isReady: readonly(isReady) }
}

/** What was stored for this user; nothing when it is of another one */
function load(key: string, userId: string | undefined): unknown {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (typeof stored !== 'object' || stored === null) return undefined
    const { owner, value } = stored as { owner?: unknown; value?: unknown }
    if (owner === userId) return value
    sessionStorage.removeItem(key)
    return undefined
  } catch {
    return undefined
  }
}
