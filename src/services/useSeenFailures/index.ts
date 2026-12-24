import { useStorage } from '@vueuse/core'

import { configManager } from '@/services/application-config'

/** Bounds the storage: what is forgotten longest ago is new again */
const MAX_SEEN = 1000

/**
 * The failures the user has seen, kept in the browser, per web service: one
 * host can serve several Web OCs.
 */
export function useSeenFailures(name: string) {
  const seen = useStorage<string[]>(
    `weboc-seen-failures-${name}-v1:${configManager.get('VITE_FEWS_WEBSERVICES_URL')}`,
    [],
    globalThis.localStorage,
    { writeDefaults: false },
  )

  return {
    allSeen(keys: string[]): boolean {
      return keys.every((key) => seen.value.includes(key))
    },
    markSeen(keys: string[]): void {
      const added = keys.filter((key) => !seen.value.includes(key))
      if (added.length) {
        seen.value = [...seen.value, ...added].slice(-MAX_SEEN)
      }
    },
    /**
     * Forgets the failures that are over. Absence from a response is not
     * proof of that, so say which ones are.
     */
    forget(isOver: (key: string) => boolean): void {
      const kept = seen.value.filter((key) => !isOver(key))
      if (kept.length !== seen.value.length) seen.value = kept
    },
  }
}
