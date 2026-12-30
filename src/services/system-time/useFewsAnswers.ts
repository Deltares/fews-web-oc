import { useSharedRequestRegistrations } from '@deltares/fews-web-oc-composables'
import { usePerformanceObserver } from '@vueuse/core'
import {
  fewsRequestTimes,
  forgetFewsRequest,
  isHeldBackBy,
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
// the cache of the browser gave says nothing about FEWS. Of another origin
// without Timing-Allow-Origin the browser tells no sizes, so then it is not
// clear whether FEWS or the cache answered.
function answerOf(entry: ResourceEntry): 'clear' | 'unclear' | undefined {
  if (entry.responseStatus === 0 || entry.deliveryType === 'cache') return
  if (entry.transferSize > 0) return 'clear'
  if (entry.encodedBodySize === 0) return 'unclear'
}

/**
 * Follows the requests to FEWS of the whole page, also the images of the map,
 * through the resource timing of the browser.
 *
 * @param onAnswer FEWS answered a request, maybe with an error status. Not
 * `isClear`: it may have been the cache of the browser.
 */
export function useFewsAnswers(onAnswer: (isClear: boolean) => void) {
  // Those of the composables, which tell no address before they are sent
  const shared = useSharedRequestRegistrations()

  usePerformanceObserver({ type: 'resource' }, (list) => {
    const answers = new Set<'clear' | 'unclear' | undefined>()
    for (const entry of list.getEntries() as ResourceEntry[]) {
      if (!isFewsUrl(entry.name) || isTimeRequest(entry.name)) continue
      forgetFewsRequest(entry.name)
      answers.add(answerOf(entry))
    }
    if (answers.has('clear')) onAnswer(true)
    else if (answers.has('unclear')) onAnswer(false)
  })

  return {
    /**
     * Whether requests sent at or before `time`, which still wait, can be why
     * a later one has no answer
     */
    isHeldBackSince: (time: number) => {
      const sharedTimes = shared.value.map((request) => request.startedAt)
      const times = [...sharedTimes, ...fewsRequestTimes()]
      return isHeldBackBy(times.filter((sentAt) => sentAt <= time))
    },
  }
}
