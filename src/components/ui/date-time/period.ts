/**
 * The month and year grid of UiPeriodPicker. A period is an index: months
 * count from year 0 (`year * 12 + month - 1`), years are the year itself.
 * A page shows 12 periods in 3 columns.
 */
export type PeriodUnit = 'month' | 'year'

export const periodPageSize = 12
export const periodColumns = 3

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** The period an ISO date (`YYYY-MM-DD`, `YYYY-MM` or `YYYY`) falls in */
export function periodIndex(iso: string, unit: PeriodUnit): number {
  const [year, month = 1] = iso.split('-').map(Number)
  return unit === 'month' ? year * 12 + (month - 1) : year
}

/** The first day of a period, as an ISO date */
export function periodStart(index: number, unit: PeriodUnit): string {
  if (unit === 'year') return `${index}-01-01`
  const year = Math.floor(index / 12)
  return `${year}-${pad2((index % 12) + 1)}-01`
}

/** The last day of a period, as an ISO date */
export function periodEnd(index: number, unit: PeriodUnit): string {
  if (unit === 'year') return `${index}-12-31`
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return `${year}-${pad2(month)}-${pad2(daysInMonth(year, month))}`
}

/** The first period on the page of a period */
export function periodPage(index: number): number {
  return Math.floor(index / periodPageSize) * periodPageSize
}

/** The two periods in order */
export function periodBounds(a: number, b: number): [number, number] {
  return a <= b ? [a, b] : [b, a]
}

/**
 * The period a key moves focus to, from `index` on the page that starts at
 * `page`: the arrow keys move a cell or a row, Page Up and Page Down a page,
 * Home and End to the ends of the page. `null` for other keys.
 */
export function periodKeyTarget(
  key: string,
  index: number,
  page: number,
): number | null {
  switch (key) {
    case 'ArrowLeft':
      return index - 1
    case 'ArrowRight':
      return index + 1
    case 'ArrowUp':
      return index - periodColumns
    case 'ArrowDown':
      return index + periodColumns
    case 'PageUp':
      return index - periodPageSize
    case 'PageDown':
      return index + periodPageSize
    case 'Home':
      return page
    case 'End':
      return page + periodPageSize - 1
    default:
      return null
  }
}
