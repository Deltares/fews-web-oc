import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { configManager } from '@/services/application-config'
import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import { RESYNC_INTERVAL_MS } from './model'

/**
 * A request for the time of FEWS that failed. `failed`: it was sent and no
 * answer can come anymore. `timedOut`: none came within the limit of the app.
 * `answered`: something did, such as an error status. `unsent`: it never left,
 * such as without a token.
 */
export class SystemTimeError extends Error {
  constructor(
    message: string,
    readonly failure: 'failed' | 'timedOut' | 'answered' | 'unsent',
  ) {
    super(message)
    this.name = 'SystemTimeError'
  }
}

export interface FetchSystemTimeOptions {
  /**
   * Take a redirect as the answer. A proxy sends an expired login to another
   * server, and following that there fails as if there is no connection.
   */
  keepRedirect?: boolean
  /** How long the answer may take */
  limitMs?: number
}

export async function fetchFewsIsoTimestamp({
  keepRedirect = false,
  limitMs = RESYNC_INTERVAL_MS,
}: FetchSystemTimeOptions = {}): Promise<Date> {
  const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')

  // Given up when the next one is asked at the latest, so requests without an
  // answer do not pile up and take the connections to FEWS. The limit also covers the wait
  // for the headers of the request, such as a token.
  const controller = new AbortController()
  let giveUp: ReturnType<typeof setTimeout> | undefined
  const tooLate = new Promise<never>((_, reject) => {
    giveUp = setTimeout(() => {
      controller.abort()
      reject(new Error('No answer'))
    }, limitMs)
  })
  let isSent = false
  try {
    const transform = createTransformRequestFn({ controller })
    const piProvider = new PiWebserviceProvider(baseUrl, {
      transformRequestFn: async (request) => {
        const sent = await transform(request)
        isSent = true
        return keepRedirect ? new Request(sent, { redirect: 'manual' }) : sent
      },
    })
    const time = await Promise.race([piProvider.getSystemTime(), tooLate])
    return parseIsoSystemTime(parseSystemTimePayload(time))
  } catch (error) {
    throw new SystemTimeError(
      `Failed to fetch FEWS system time: ${error}`,
      isSent ? failureOf(error, controller.signal) : 'unsent',
    )
  } finally {
    clearTimeout(giveUp)
  }
}

// `fetch` itself rejects with a TypeError when no answer comes. An error status
// is thrown with its response.
function failureOf(error: unknown, signal: AbortSignal) {
  if (signal.aborted) return 'timedOut'
  return error instanceof TypeError ? 'failed' : 'answered'
}

function parseSystemTimePayload(rawPayload: string): string {
  const trimmed = rawPayload.trim()
  if (trimmed.length === 0) {
    throw new Error('FEWS system time response was empty')
  }
  return trimmed
}

function parseIsoSystemTime(isoDateText: string): Date {
  const parsed = new Date(isoDateText)
  if (Number.isNaN(parsed.getTime())) {
    throw new RangeError(
      `FEWS system time response was not a valid ISO8601 timestamp: ${isoDateText}`,
    )
  }
  return parsed
}
