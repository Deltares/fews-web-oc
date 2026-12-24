/**
 * The run index: the number in brackets that the backend writes in the name
 * of a series of a run, "Discharge [2] Forecast", and in the line of that
 * run in the forecast legend, "Model: [2] …".
 */

const BRACKET_NUMBERS = /\[(\d+)\]/g

function getBracketNumbers(text: string): number[] {
  return [...text.matchAll(BRACKET_NUMBERS)].map((match) => Number(match[1]))
}

const LEADING_INDEX = /^\[(\d+)\]/

/**
 * The run index of a line of the forecast legend.
 *
 * The backend writes the name of the model first and then the index,
 * "Model: [2] …", and the name can have a number of its own, "M [3]: [1] …":
 * the index is the last number. A line of the run line starts with its
 * index, "[2] Model · T0 …", and its name comes after it.
 */
export function getLegendLineIndex(line: string): number | undefined {
  const leading = LEADING_INDEX.exec(line)
  return leading ? Number(leading[1]) : getBracketNumbers(line).at(-1)
}

/** The run indexes the forecast legend has a line for. */
export function getLegendRunIndexes(forecastLegend?: string): Set<number> {
  const indexes = new Set<number>()
  for (const line of forecastLegend?.split('\n') ?? []) {
    const index = getLegendLineIndex(line)
    if (index !== undefined) indexes.add(index)
  }
  return indexes
}

/** All numbers in brackets in the name of a series, in their order. */
export function getNameIndexes(name: string): number[] {
  return getBracketNumbers(name)
}

/**
 * The run index in the name of a series.
 *
 * A number in brackets can also be part of the name of a location. So it is
 * a run index only when the forecast legend has a line for it; the last one
 * when several are, as the backend writes the index after the name.
 */
export function findRunIndex(
  name: string,
  legendIndexes: Set<number>,
): number | undefined {
  return getBracketNumbers(name).findLast((number) => legendIndexes.has(number))
}

/** The line of the forecast legend for the run of a series, by its name. */
export function findLegendLine(
  name: string,
  forecastLegend?: string,
): string | undefined {
  if (!forecastLegend) return undefined
  const index = findRunIndex(name, getLegendRunIndexes(forecastLegend))
  if (index === undefined) return undefined
  return forecastLegend
    .split('\n')
    .find((line) => getLegendLineIndex(line) === index)
}
