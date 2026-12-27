import { useI18n } from 'vue-i18n'

import { toHumanReadableTime, toShortHumanReadableDate } from '@/lib/date'
import { systemTimeAuthority } from '@/services/system-time'

/** "… status not available since 19:20", with the date after a day */
export function useUnavailableText() {
  const { t } = useI18n()

  return function unavailableText(
    source: 'import' | 'export' | 'task',
    since: number | undefined,
  ): string[] {
    if (since === undefined) return []
    const date = systemTimeAuthority.fromClientTime(since)
    const time =
      Date.now() - since < 24 * 60 * 60 * 1000
        ? toHumanReadableTime(date)
        : toShortHumanReadableDate(date)
    return [t(`status.unavailable.${source}`, { time })]
  }
}
