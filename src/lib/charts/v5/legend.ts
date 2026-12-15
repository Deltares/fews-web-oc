import {
  createLegendSwatch,
  type LegendEntry,
} from '@deltares/fews-web-oc-charts'
import { getMatchingIndexedString, type Tag } from '@/lib/charts/tags'
import { getThresholdLegendGroupLabel } from '@/lib/charts/thresholds'

export function getV5LegendTags(
  entries: readonly LegendEntry[],
  forecastLegend?: string,
): Tag[] {
  const serializer = new XMLSerializer()

  const toTag = (entry: LegendEntry, parentId?: string, level = 0): Tag[] => [
    {
      id: entry.id,
      name: entry.id.startsWith('group:threshold%3A')
        ? getThresholdLegendGroupLabel(entry.label)
        : entry.label,
      disabled: entry.visibility === 'hidden',
      legendSvg: serializer.serializeToString(
        createLegendSwatch(getLegendSymbol(entry)),
      ),
      tooltip: getMatchingIndexedString(entry.label, forecastLegend),
      interactive: !entry.disabled,
      parentId,
      level,
    },
    ...entry.children.flatMap((child) => toTag(child, entry.id, level + 1)),
  ]

  return entries.flatMap((entry) => toTag(entry))
}

function getLegendSymbol(entry: LegendEntry): LegendEntry['symbol'] {
  const child = entry.children[0]
  return child ? getLegendSymbol(child) : entry.symbol
}
