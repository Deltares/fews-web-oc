import type { ImportExportStatusItem } from './statusTypes'

export type StatusResult =
  'successful' | 'partlySuccessful' | 'failed' | 'neverSuccessful' | 'suspended'

export interface StatusIcon {
  icon: string
  result: StatusResult
}

/**
 * Pick an icon based on the file counts and flags. The backend's `status` is
 * optional free text, so it is not used here. Icons match the task overview.
 */
export function getStatusIcon(
  item: Pick<
    ImportExportStatusItem,
    | 'suspended'
    | 'filesFailedCount'
    | 'filesSuccessfulCount'
    | 'lastSuccessfulTime'
  >,
): StatusIcon {
  if (item.suspended) {
    return { icon: 'mdi-pause-circle', result: 'suspended' }
  }
  if (item.filesFailedCount > 0) {
    return item.filesSuccessfulCount > 0
      ? { icon: 'mdi-progress-check', result: 'partlySuccessful' }
      : { icon: 'mdi-alert-circle-outline', result: 'failed' }
  }
  if (!item.lastSuccessfulTime) {
    return { icon: 'mdi-help-circle-outline', result: 'neverSuccessful' }
  }
  return { icon: 'mdi-check-circle', result: 'successful' }
}
