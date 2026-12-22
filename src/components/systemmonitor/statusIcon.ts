import type { ImportExportStatusItem } from './statusTypes'

export type StatusResult =
  'successful' | 'partlySuccessful' | 'failed' | 'neverSuccessful' | 'suspended'

export interface StatusIcon {
  icon: string
  result: StatusResult
  /** Color of the result, a theme token */
  color: string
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
    return {
      icon: 'mdi-pause-circle',
      result: 'suspended',
      color: 'var(--ui-muted)',
    }
  }
  if (item.filesFailedCount > 0) {
    return item.filesSuccessfulCount > 0
      ? {
          icon: 'mdi-progress-check',
          result: 'partlySuccessful',
          color: 'var(--ui-warning)',
        }
      : {
          icon: 'mdi-alert-circle-outline',
          result: 'failed',
          color: 'var(--ui-error)',
        }
  }
  if (!item.lastSuccessfulTime) {
    return {
      icon: 'mdi-help-circle-outline',
      result: 'neverSuccessful',
      color: 'var(--ui-muted)',
    }
  }
  return {
    icon: 'mdi-check-circle',
    result: 'successful',
    color: 'var(--ui-success)',
  }
}
