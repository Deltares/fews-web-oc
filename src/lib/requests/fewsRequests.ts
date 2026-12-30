/**
 * What the app knows of its requests to FEWS: which URLs are of FEWS, and which
 * requests have no answer yet. An answer shows that FEWS can be reached, a
 * request that still waits that it may just be slow.
 */
import { configManager } from '@/services/application-config'

/** Longer than a browser waits for an answer, so it is not coming */
const WAIT_LIMIT_MS = 5 * 60_000
/** How long a few requests that wait can say that FEWS may just be slow */
const HOLD_LIMIT_MS = 2 * 60_000
/** How many requests a browser sends to one server at once, over HTTP/1.1 */
const CONNECTIONS = 6

/** When each request without an answer was sent, by URL */
const sent = new Map<string, number>()

function fewsBaseUrl(): URL | undefined {
  const base = configManager.get('VITE_FEWS_WEBSERVICES_URL')
  if (base === undefined || !globalThis.location) return
  return new URL(base.endsWith('/') ? base : `${base}/`, location.href)
}

export function isFewsUrl(url: string): boolean {
  const base = fewsBaseUrl()
  return !!base && new URL(url, location.href).href.startsWith(base.href)
}

/** The browser tells less about requests to another origin */
export function isFewsOnOtherOrigin(): boolean {
  const base = fewsBaseUrl()
  return !!base && base.origin !== location.origin
}

/** The request the connection is judged by, which tells its own outcome */
export function isTimeRequest(url: string): boolean {
  return new URL(url, location.href).pathname.endsWith('/systemtime')
}

function forgetOld() {
  for (const [url, sentAt] of sent) {
    // oxlint-disable-next-line weboc/no-computer-clock -- how long a request waits, not a time of the data
    if (Date.now() - sentAt > WAIT_LIMIT_MS) sent.delete(url)
  }
}

/**
 * A request is about to be sent.
 *
 * @returns forgets it again, for one that is aborted
 */
export function noteFewsRequest(url: string): () => void {
  if (!isFewsUrl(url) || isTimeRequest(url)) return () => {}
  forgetOld()
  const href = new URL(url, location.href).href
  // oxlint-disable-next-line weboc/no-computer-clock -- how long a request waits, not a time of the data
  const sentAt = Date.now()
  sent.set(href, sentAt)
  return () => {
    // Not one of the same URL that was sent later
    if (sent.get(href) === sentAt) sent.delete(href)
  }
}

/** It was answered, or it failed */
export function forgetFewsRequest(url: string) {
  sent.delete(url)
}

/** When the requests that still wait for their answer were sent */
export function fewsRequestTimes(): number[] {
  forgetOld()
  return [...sent.values()]
}

/**
 * Whether requests that wait, sent at `sentTimes`, can be why a later request
 * has no answer. As many as fill the connections of the browser keep it from
 * being sent. A few only say that FEWS may be slow, and not for ever.
 */
export function isHeldBackBy(sentTimes: readonly number[]): boolean {
  // oxlint-disable-next-line weboc/no-computer-clock -- how long a request waits, not a time of the data
  const now = Date.now()
  const waits = sentTimes.map((sentAt) => now - sentAt)
  const waiting = waits.filter((wait) => wait <= WAIT_LIMIT_MS)
  if (waiting.length >= CONNECTIONS) return true
  return waiting.some((wait) => wait < HOLD_LIMIT_MS)
}
