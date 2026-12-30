/** Between the text of the label of the chosen time and its box, both sides */
const PADDING = 12

export interface ChosenTimeLabelOptions {
  /** The width of the plot; 0 while it is not known */
  plotWidth: number
  /** Then a date without its year is not clear, so the label stays whole */
  isLongPeriod: boolean
  formatFull: (time: number) => string
  formatShort: (time: number) => string
  getTextWidth: (text: string) => number
}

/**
 * Times with every month and a day of two digits, for the widest label that a
 * locale can write. One hour in every three gives each time zone an hour of two
 * digits, also on a 12-hour clock, both before and after noon.
 */
const WIDEST_TIMES = Array.from({ length: 12 }, (_, month) =>
  Array.from({ length: 8 }, (_, part) =>
    Date.UTC(2000, month, 20, part * 3, 58),
  ),
).flat()

/** The text of the label below the plot: without the year in a narrow plot */
export function createChosenTimeFormat({
  plotWidth,
  isLongPeriod,
  formatFull,
  formatShort,
  getTextWidth,
}: ChosenTimeLabelOptions) {
  if (isLongPeriod || plotWidth <= 0) return formatFull
  // Decided by the widest date, so the year does not come and go with the
  // chosen time. As with digits of one width.
  const widest = Math.max(
    ...WIDEST_TIMES.map((time) =>
      getTextWidth(formatFull(time).replaceAll(/\d/g, '0')),
    ),
  )
  return widest + PADDING > plotWidth ? formatShort : formatFull
}
