import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UiScrollSection } from '@/components/ui/scroll-marks'
import { runsOf } from '@/lib/list/runs'
import { statusItemKey } from '@/stores/importExportStatus'
import type { ImportExportStatusItem } from './statusTypes'

const hasFailed = (item: ImportExportStatusItem) => item.filesFailedCount > 0

/** The columns with names, where the first letter says where a row is */
const nameColumns = ['dataFeed', 'directory', 'lastSuccessfulFile'] as const
type NameColumn = (typeof nameColumns)[number]
const isNameColumn = (column: string | undefined): column is NameColumn =>
  (nameColumns as readonly (string | undefined)[]).includes(column)

/** The first letter of a name in capitals, one group for all digits */
function letterOf(name: string | undefined, locale: string): string {
  const [first = '–'] = name?.trim() ?? ''
  return /\d/.test(first) ? '0-9' : first.toLocaleUpperCase(locale)
}

/** The look of failed feeds, as that of critical messages in the logs */
const failedLook = { color: 'error', strong: true, long: true } as const

/**
 * The marks along the import and export status, for UiScrollMarks: the first
 * letters when the rows are sorted by a name, the types when they are sorted
 * by type or not at all, and the feeds with failed files in any order.
 */
export function useStatusSections(
  items: MaybeRefOrGetter<readonly ImportExportStatusItem[]>,
  sortedBy: MaybeRefOrGetter<string | undefined>,
) {
  const { t, locale } = useI18n()

  const failedText = (count: number) =>
    t('importExportStatus.marks.failed', { count })

  function sectionsOf(
    rows: readonly ImportExportStatusItem[],
    column: string | undefined,
  ): UiScrollSection[] {
    const isByType = column === undefined || column === 'statusType'
    if (!isByType && !isNameColumn(column)) return []
    const groups = isNameColumn(column)
      ? runsOf(rows, (item) => letterOf(item[column], locale.value))
      : runsOf(rows, (item) => t(`importExportStatus.${item.statusType}`))
    return groups.map(
      ({ key, index, rows: { length: count }, rows: feeds }) => {
        const failed = feeds.filter(hasFailed).length
        const details = [t('importExportStatus.marks.feeds', { count }, count)]
        if (failed) details.unshift(failedText(failed))
        return {
          id: key,
          index,
          label: key,
          detail: details.join(', '),
          priority: failed ? 1 : 0,
          ...(failed ? failedLook : {}),
        }
      },
    )
  }

  return computed<UiScrollSection[]>(() => {
    const rows = toValue(items)
    const failed = runsOf(rows, hasFailed).filter(({ key }) => key)
    const places = failed.map(({ index, rows: feeds }): UiScrollSection => ({
      id: `failed:${statusItemKey(feeds[0])}`,
      index,
      label: feeds[0].dataFeed,
      detail: failedText(feeds.length),
      place: { rows: feeds.length, first: true },
      ...failedLook,
    }))
    return [...sectionsOf(rows, toValue(sortedBy)), ...places].sort(
      (a, b) => a.index - b.index,
    )
  })
}
