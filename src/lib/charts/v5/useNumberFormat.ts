import { useI18n } from 'vue-i18n'

/** Without a number of decimals it has all that the value has */
export type FormatNumber = (value: number, digits?: number) => string

/** The most that `Intl` can write in every browser */
const ALL_DIGITS = 20

/**
 * The values of a chart: in the legend, at a reading line or a chosen time, in
 * the tooltip and in the plot. With the decimal sign of the language, and never
 * with a sign between thousands, as "1.235" is then either of two numbers.
 */
export function useNumberFormat(): FormatNumber {
  const { n } = useI18n()
  return (value, digits) =>
    n(value, {
      useGrouping: false,
      minimumFractionDigits: digits ?? 0,
      maximumFractionDigits: digits ?? ALL_DIGITS,
    })
}
