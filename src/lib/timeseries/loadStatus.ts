/** How the time series requests of a display are doing, by request key */
export interface SeriesLoadStatus {
  /** All request keys */
  keys: string[]
  /** Keys without a response that has not failed yet */
  pendingKeys: string[]
  /** Pending keys of series that were answered before, over another period */
  reloadingKeys: string[]
  /** Keys that could not be loaded */
  failedKeys: string[]
  /** Failed keys that are being loaded again */
  retryingKeys: string[]
  /** Whether a request with a previous response is in progress */
  refreshing: boolean
  /** Loads these requests again */
  retry: (keys: string[]) => void
}
