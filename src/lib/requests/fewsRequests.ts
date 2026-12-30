/**
 * What the app knows of its requests to FEWS: which URLs are of FEWS, and which
 * requests have no answer yet. An answer shows that FEWS can be reached, a
 * request that still waits that it may just be slow.
 */
import { configManager } from '@/services/application-config'

/** Longer than a browser waits for an answer, so it is not coming */
const WAIT_LIMIT_MS = 5 * 60_000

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

/** A request is about to be sent */
export function noteFewsRequest(url: string) {
  if (!isFewsUrl(url) || isTimeRequest(url)) return
  forgetOld()
  // oxlint-disable-next-line weboc/no-computer-clock -- how long a request waits, not a time of the data
  sent.set(new URL(url, location.href).href, Date.now())
}

/** It was answered, or it failed */
export function forgetFewsRequest(url: string) {
  sent.delete(url)
}

/** Whether a request sent at or before `time` still waits for its answer */
export function isFewsRequestWaitingSince(time: number): boolean {
  forgetOld()
  return [...sent.values()].some((sentAt) => sentAt <= time)
}
