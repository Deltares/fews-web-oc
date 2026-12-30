import { ref } from 'vue'
import { RETRY_MS } from './model'

/**
 * Whether FEWS can be reached, as the requests for its time tell. One request
 * without an answer says nothing. FEWS is asked again soon, and the connection
 * is lost when that gives no answer either.
 *
 * @param retry asks FEWS again
 */
export function createConnectionState(retry: () => void) {
  const isLost = ref(false)
  /** When the first request without an answer gave up */
  let silentSince: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  function answered() {
    clearTimeout(timer)
    silentSince = undefined
    isLost.value = false
  }

  /** @param askedAt when the request without an answer was sent */
  function unanswered(askedAt: number) {
    if (silentSince === undefined) silentSince = Date.now()
    // A request that was on its way at that time is part of the same hiccup
    else if (askedAt - silentSince >= RETRY_MS / 2) isLost.value = true
    clearTimeout(timer)
    timer = setTimeout(retry, RETRY_MS)
  }

  return {
    isLost,
    /** Since the last answer some request got none */
    isSilent: () => silentSince !== undefined,
    answered,
    unanswered,
    stop: () => clearTimeout(timer),
  }
}
