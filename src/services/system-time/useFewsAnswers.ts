import { useSharedRequestRegistrations } from '@deltares/fews-web-oc-composables'
import { usePerformanceObserver } from '@vueuse/core'
import {
  forgetFewsRequest,
  isFewsRequestWaitingSince,
  isFewsUrl,
  isTimeRequest,
} from '@/lib/requests/fewsRequests'

type ResourceEntry = PerformanceEntry & {
  /** Not in WebKit, which lists no requests without an answer */
  responseStatus?: number
  deliveryType?: string
  transferSize: number
  encodedBodySize: number
}

// A request without an answer is listed with status 0, if it is listed. What
// the cache of the browser gave says nothing about FEWS, where it can be told.
function isAnswer(entry: ResourceEntry): boolean {
  if (entry.responseStatus === 0) return false
  if (entry.deliveryType === 'cache') return false
  return entry.transferSize > 0 || entry.encodedBodySize === 0
}

/**
 * Follows the requests to FEWS of the whole page, also the images of the map,
 * through the resource timing of the browser.
 *
 * @param onAnswer FEWS answered a request, maybe with an error status
 */
export function useFewsAnswers(onAnswer: () => void) {
  // Those of the composables, which tell no address before they are sent
  const shared = useSharedRequestRegistrations()

  usePerformanceObserver({ type: 'resource' }, (list) => {
    let hasAnswer = false
    for (const entry of list.getEntries() as ResourceEntry[]) {
      if (!isFewsUrl(entry.name) || isTimeRequest(entry.name)) continue
      forgetFewsRequest(entry.name)
      hasAnswer ||= isAnswer(entry)
    }
    if (hasAnswer) onAnswer()
  })

  return {
    /** Whether a request sent at or before `time` still waits for an answer */
    isWaitingSince: (time: number) =>
      shared.value.some((request) => request.startedAt <= time) ||
      isFewsRequestWaitingSince(time),
  }
}
