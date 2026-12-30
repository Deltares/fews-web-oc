/**
 * A value of a chart: in the legend, at a reading line or a chosen time, in the
 * tooltip and in the plot. With a decimal point in every language, as the axes
 * and the names of thresholds have, and without a sign between thousands.
 *
 * @param digits - Without it the text has all the decimals of the value
 */
export const formatNumber = (value: number, digits?: number): string =>
  digits === undefined ? `${value}` : value.toFixed(digits)
