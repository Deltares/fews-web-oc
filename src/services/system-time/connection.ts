import { ref } from 'vue'
import { randomFraction } from './random'
import { RETRY_STEPS_MS } from './model'

export interface Silence {
  /** When the request without an answer was sent */
  askedAt: number
  /** It failed, rather than that the time limit of the app gave it up */
  hasFailed: boolean
  /** A request that was sent because of an earlier one without an answer */
  isRetry: boolean
}

/**
 * Whether FEWS can be reached, as its requests tell. One request for the time
 * without an answer says nothing: FEWS is asked again, after ever longer waits,
 * and the connection is lost when that gives no answer either, and no other
 * request got one meanwhile.
 *
 * @param retry asks FEWS again, without following a redirect
 * @param isWaitingSince whether a request of then still waits for an answer
 */
export function createConnectionState(
  retry: () => Promise<unknown>,
  isWaitingSince: (time: number) => boolean,
) {
  const isLost = ref(false)
  /** When FEWS last answered any request, on the clock of this computer */
  const lastContact = ref<number>()
  let silence:
    | { askedAt: number; gaveUpAt: number; hasFailed: boolean }
    | undefined
  let retries = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  function reset() {
    clearTimeout(timer)
    silence = undefined
    retries = 0
    isLost.value = false
  }

  function contact(at = Date.now()) {
    lastContact.value = at
    reset()
  }

  function schedule() {
    const step = Math.min(retries++, RETRY_STEPS_MS.length - 1)
    // Not all pages at the same moment
    const delay = RETRY_STEPS_MS[step] * (0.8 + 0.4 * randomFraction())
    clearTimeout(timer)
    timer = setTimeout(async () => {
      await retry()
      if (silence) schedule()
    }, delay)
  }

  function unanswered({ askedAt, hasFailed, isRetry }: Silence) {
    // FEWS answered something else since it was asked
    if (lastContact.value !== undefined && lastContact.value > askedAt) return
    if (!silence) {
      silence = { askedAt, gaveUpAt: Date.now(), hasFailed }
      schedule()
      return
    }
    silence.hasFailed ||= hasFailed
    // Only a retry can tell: a redirect to a sign-in page, which fails like a
    // lost network, is an answer to it
    if (!isRetry || askedAt < silence.gaveUpAt) return
    // Requests from before the silence that still wait may be what holds up the
    // request for the time, when it was the app that gave it up
    if (silence.hasFailed || !isWaitingSince(silence.askedAt)) {
      isLost.value = true
    }
  }

  return { isLost, lastContact, contact, unanswered, stop: reset }
}
