import { useStorage } from '@vueuse/core'

/**
 * The failures the user has seen, kept in the browser. A failure that has
 * recovered is forgotten, so that it counts as new when it returns.
 */
export function useSeenFailures(name: string) {
  const seen = useStorage<string[]>(
    `weboc-seen-failures-${name}-v1`,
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
      if (added.length) seen.value = [...seen.value, ...added]
    },
    /** Forgets the keys in `scope` that are no longer among `failing`. */
    forgetRecovered(failing: string[], scope = ''): void {
      const kept = seen.value.filter(
        (key) => !key.startsWith(scope) || failing.includes(key),
      )
      if (kept.length !== seen.value.length) seen.value = kept
    },
  }
}
