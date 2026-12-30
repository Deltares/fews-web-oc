import { computed, type ComputedRef, type InjectionKey } from 'vue'
import type { TableSeriesData } from '@/lib/table/tableData'

/** The texts of a table cell that are not drawn: for screen readers */
export interface TableCellTexts {
  noValue: string
  edited: string
  comment: string
  quality: Record<NonNullable<TableSeriesData['flagEdit']>, string>
}

/** The names of the qualities in the list of an edit field, by their key */
export const flagEditTexts: Record<
  NonNullable<TableSeriesData['flagEdit']>,
  string
> = {
  Reliable: 'timeSeriesTable.quality.reliable',
  Doubtful: 'timeSeriesTable.quality.doubtful',
  Unreliable: 'timeSeriesTable.quality.unreliable',
  'Persistent Unreliable': 'timeSeriesTable.flag.persistentUnreliable',
  'Accumulation Reset': 'timeSeriesTable.flag.accumulationReset',
}

export const defaultTableCellTexts: TableCellTexts = {
  noValue: 'No value',
  edited: 'Edited',
  comment: 'Has a comment',
  quality: {
    Reliable: 'Reliable',
    Doubtful: 'Doubtful',
    Unreliable: 'Unreliable',
    'Persistent Unreliable': 'Persistent unreliable',
    'Accumulation Reset': 'Accumulation reset',
  },
}

/**
 * The table gives its cells their texts, so a cell does not look up the
 * translations itself: cells are made and removed all the time while the
 * table scrolls.
 */
export const tableCellTextsKey: InjectionKey<ComputedRef<TableCellTexts>> =
  Symbol('tableCellTexts')

export function createTableCellTexts(
  t: (key: string) => string,
): ComputedRef<TableCellTexts> {
  return computed(() => ({
    noValue: t('timeSeriesTable.noValue'),
    edited: t('timeSeriesTable.edited'),
    comment: t('timeSeriesTable.hasComment'),
    quality: {
      Reliable: t('timeSeriesTable.quality.reliable'),
      Doubtful: t('timeSeriesTable.quality.doubtful'),
      Unreliable: t('timeSeriesTable.quality.unreliable'),
      'Persistent Unreliable': t(
        'timeSeriesTable.quality.persistentUnreliable',
      ),
      'Accumulation Reset': t('timeSeriesTable.quality.accumulationReset'),
    },
  }))
}
