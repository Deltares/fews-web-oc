import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { configManager } from '@/services/application-config'
import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import { RESYNC_INTERVAL_MS } from './model'

export async function fetchFewsIsoTimestamp(): Promise<Date> {
  const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')

  // Given up when the next one is asked, so requests without an answer do not
  // pile up and take the connections to FEWS. The limit also covers the wait
  // for the headers of the request, such as a token.
  const controller = new AbortController()
  let giveUp: ReturnType<typeof setTimeout> | undefined
  const tooLate = new Promise<never>((_, reject) => {
    giveUp = setTimeout(() => {
      controller.abort()
      reject(new Error('No answer'))
    }, RESYNC_INTERVAL_MS)
  })
  try {
    const piProvider = new PiWebserviceProvider(baseUrl, {
      transformRequestFn: createTransformRequestFn({ controller }),
    })
    const time = await Promise.race([piProvider.getSystemTime(), tooLate])
    return parseIsoSystemTime(parseSystemTimePayload(time))
  } catch (error) {
    throw new Error(`Failed to fetch FEWS system time: ${error}`)
  } finally {
    clearTimeout(giveUp)
  }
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
    throw new TypeError(
      `FEWS system time response was not a valid ISO8601 timestamp: ${isoDateText}`,
    )
  }
  return parsed
}
