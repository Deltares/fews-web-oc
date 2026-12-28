/** How the time series requests of a display are doing, by request key */
export interface SeriesLoadStatus {
  /** All request keys */
  keys: string[]
  /** Keys without a response that has not failed yet */
  pendingKeys: string[]
  /** Which series each key asks, without period and resolution */
  dataKeys: Record<string, string>
  /** Keys that could not be loaded */
  failedKeys: string[]
  /** Failed keys that are being loaded again */
  retryingKeys: string[]
  /** The period asked, as far as it is shown */
  period?: [Date, Date]
  /**
   * The whole period asked, so also that of the answers that are not pending.
   * It does not change each time a running period moves.
   */
  requestedPeriod?: [Date, Date]
  /** Loads these requests again */
  retry: (keys: string[]) => void
}
