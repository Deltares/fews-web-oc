import { onScopeDispose } from 'vue'
import type { Router } from 'vue-router'
import { TIME_QUERY } from '@/lib/dashboard/fullDisplay'

/**
 * Back and forward of the browser bring an entry of the history back with the
 * time in its address. Once the user follows the current time, the times of
 * before are not wanted any more.
 *
 * Each entry keeps in its state how often the current time had been followed
 * when the user was there last. An entry with a lower number loses its time.
 * The count is kept for the tab, as the history is, so also after a reload.
 */
const COUNT_KEY = 'weboc-follow-now-count'
const STATE_KEY = 'followNowCount'

function followCount(): number {
  return Number(sessionStorage.getItem(COUNT_KEY))
}

/** The times that are now in the history are not to come back */
export function forgetFormerTimes() {
  sessionStorage.setItem(COUNT_KEY, String(followCount() + 1))
}

/** The entry of the history that is shown is of now */
function stampEntry() {
  const count = followCount()
  if ((window.history.state?.[STATE_KEY] ?? 0) === count) return
  window.history.replaceState(
    { ...window.history.state, [STATE_KEY]: count },
    '',
  )
}

function withoutTime(address: string): string {
  const url = new URL(address, window.location.origin)
  if (!url.searchParams.has(TIME_QUERY)) return address
  url.searchParams.delete(TIME_QUERY)
  return url.pathname + url.search + url.hash
}

/** Takes the time from the address of an entry from before now */
function dropFormerTime() {
  const { state } = window.history
  // Without a state it is a new entry, such as of a link within the page
  if (!state || (state[STATE_KEY] ?? 0) >= followCount()) return
  const { pathname, search, hash } = window.location
  window.history.replaceState(
    // The router writes `current` back when it leaves the entry
    { ...state, current: state.current && withoutTime(state.current) },
    '',
    withoutTime(pathname + search + hash),
  )
}

/** Call it once, in the setup of the app. */
export function useFormerTimes(router: Router) {
  stampEntry()
  // Captured: before the router reads the address
  window.addEventListener('popstate', dropFormerTime, { capture: true })
  const stop = router.afterEach((_to, _from, failure) => {
    if (!failure) stampEntry()
  })
  onScopeDispose(() => {
    window.removeEventListener('popstate', dropFormerTime, { capture: true })
    stop()
  })
}
