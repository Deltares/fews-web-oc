import { vi } from 'vite-plus/test'

type Listener = (event: { matches: boolean; media: string }) => void

/**
 * Stubs `matchMedia` with media queries the test can change, e.g.
 * `(pointer: coarse)`. Queries that are not given never match.
 */
export function mockMediaQueries(initial: Record<string, boolean>) {
  const matches = new Map(Object.entries(initial))
  const listeners = new Map<string, Set<Listener>>()

  function query(media: string) {
    return {
      media,
      get matches() {
        return matches.get(media) ?? false
      },
      addEventListener: (_: string, listener: Listener) => {
        const set = listeners.get(media) ?? new Set<Listener>()
        set.add(listener)
        listeners.set(media, set)
      },
      removeEventListener: (_: string, listener: Listener) => {
        listeners.get(media)?.delete(listener)
      },
    }
  }

  vi.stubGlobal('matchMedia', vi.fn(query))
  return {
    change(media: string, value: boolean) {
      matches.set(media, value)
      for (const listener of listeners.get(media) ?? []) {
        listener({ matches: value, media })
      }
    },
  }
}
