import { useDocumentVisibility } from '@vueuse/core'
import { watch } from 'vue'

/**
 * Polls with one request for all its subscribers, at the pace of the most
 * impatient one. Nothing is requested without subscribers or while the page is
 * hidden; data that is too old is loaded as soon as either returns.
 *
 * Call inside an effect scope, such as a Pinia setup store.
 */
export function createSharedPoller(load: () => Promise<void>) {
  const subscribers = new Set<{ intervalMs: number }>()
  const visibility = useDocumentVisibility()
  let timer: ReturnType<typeof setTimeout> | undefined
  let loading = false
  let stale = false
  let loadedAt = -Infinity

  function schedule(): void {
    clearTimeout(timer)
    if (loading || !subscribers.size || visibility.value !== 'visible') return

    const intervalMs = Math.min(
      ...[...subscribers].map((subscriber) => subscriber.intervalMs),
    )
    // Never at once: a panel that mounts in the same tick as the first
    // subscriber can still postpone the request it makes itself
    timer = setTimeout(run, Math.max(0, loadedAt + intervalMs - Date.now()))
  }

  async function run(): Promise<void> {
    loading = true
    stale = false
    try {
      await load()
    } catch (error) {
      console.warn(error)
    } finally {
      loading = false
      loadedAt = stale ? -Infinity : Date.now()
      schedule()
    }
  }

  watch(visibility, schedule)

  return {
    /** Starts polling for a subscriber; returns how to unsubscribe. */
    subscribe(intervalMs: number): () => void {
      const subscriber = { intervalMs }
      subscribers.add(subscriber)
      schedule()
      return () => {
        subscribers.delete(subscriber)
        schedule()
      }
    },
    /** The data does not cover what is now asked for: load it again. */
    invalidate(): void {
      stale = true
      loadedAt = -Infinity
      schedule()
    },
    /** The data was obtained elsewhere, so the next request can wait. */
    postpone(): void {
      loadedAt = Date.now()
      schedule()
    },
  }
}
