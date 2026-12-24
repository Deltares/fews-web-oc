/** A 401 is only worth telling when logging in again does not solve it. */
const LOGIN_GRACE_MS = 5 * 60 * 1000

/** How often to ask again for what is not allowed or not offered */
export const REFUSED_RETRY_MS = 30 * 60 * 1000

export interface RequestFailure {
  /** When requests started to fail */
  since: number
  /**
   * Not allowed (403), or not offered by this web service (404): nothing to
   * warn about on a button, and no reason to keep asking.
   */
  refused: boolean
  /** Probably an expired login, too recent to tell the user */
  pending: boolean
}

export function nextFailure(
  previous: RequestFailure | undefined,
  error: unknown,
): RequestFailure {
  // The request library passes the response as the cause
  const cause = error instanceof Error ? error.cause : undefined
  const status = cause instanceof Response ? cause.status : undefined
  const since = previous?.since ?? Date.now()
  return {
    since,
    refused: status === 403 || status === 404,
    pending: status === 401 && Date.now() - since < LOGIN_GRACE_MS,
  }
}

/** Since when to say that the status is not available, if at all */
export function unavailableSince(
  failure: RequestFailure | undefined,
): number | undefined {
  return failure?.pending ? undefined : failure?.since
}
