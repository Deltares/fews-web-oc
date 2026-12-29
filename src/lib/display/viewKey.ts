import type { DisplayConfig } from './DisplayConfig'

/**
 * The same for another period or another answer of one display and location.
 * Without the id of the plot, as that is another one after each answer for a
 * display that FEWS gives none.
 */
export function getViewKey({
  nodeId,
  title,
  index,
  subplots,
}: DisplayConfig): string {
  const locationIds = subplots.flatMap(({ series }) =>
    series.map(({ locationId }) => locationId),
  )
  return JSON.stringify([nodeId, title, index, ...new Set(locationIds)])
}
