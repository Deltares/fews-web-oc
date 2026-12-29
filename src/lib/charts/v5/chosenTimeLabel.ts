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

/** The text of the label below the plot: without the year in a narrow plot */
export function createChosenTimeFormat({
  plotWidth,
  isLongPeriod,
  formatFull,
  formatShort,
  getTextWidth,
}: ChosenTimeLabelOptions) {
  return (time: number): string => {
    const full = formatFull(time)
    if (isLongPeriod || plotWidth <= 0) return full
    // As with digits of one width, so the text does not change with the time
    const width = getTextWidth(full.replaceAll(/\d/g, '0')) + PADDING
    return width > plotWidth ? formatShort(time) : full
  }
}
