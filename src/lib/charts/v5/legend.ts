import {
  createLegendSwatch,
  type LegendEntry,
} from '@deltares/fews-web-oc-charts'
import { getMatchingIndexedString, type Tag } from '@/lib/charts/tags'

export function getV5LegendTags(
  entries: readonly LegendEntry[],
  forecastLegend?: string,
): Tag[] {
  const serializer = new XMLSerializer()

  // A mark without a label gets its id, which is not a name for the user
  const named = entries.filter(
    (entry) => entry.label.trim() && entry.label !== entry.id,
  )

  return named.map((entry) => ({
    id: entry.id,
    name: entry.label,
    disabled: entry.visibility === 'hidden',
    legendSvg: serializer.serializeToString(
      createLegendSwatch(getLegendSymbol(entry)),
    ),
    tooltip: getMatchingIndexedString(entry.label, forecastLegend),
    interactive: !entry.disabled,
  }))
}

function getLegendSymbol(entry: LegendEntry): LegendEntry['symbol'] {
  const child = entry.children[0]
  return child ? getLegendSymbol(child) : entry.symbol
}
