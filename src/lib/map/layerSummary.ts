import type { AggregationItem } from '@/lib/aggregation'

/** One thing the button of the layer says next to the name of the layer */
export interface LayerSummaryPart {
  id: 'period' | 'member' | 'taskRun'
  /** Without a text there is an icon */
  text?: string
  icon?: string
  /** In full, for screen readers */
  label: string
}

type Translate = (key: string, named?: Record<string, unknown>) => string

export interface LayerSummaryState {
  /** The period that the values are summed over; none while that is off */
  aggregation?: AggregationItem
  /** The chosen member and all there are; none without a choice */
  member?: { id: string; ids: string[] }
  hasTaskRun: boolean
}

export function getLayerSummary(
  { aggregation, member, hasTaskRun }: LayerSummaryState,
  t: Translate,
): LayerSummaryPart[] {
  const parts: LayerSummaryPart[] = []
  if (aggregation) {
    const { icon, shortLabel, label } = aggregation
    parts.push({
      id: 'period',
      ...(icon && !shortLabel ? { icon } : { text: shortLabel || label }),
      label: `${t('wms.accumulation')} ${label}`,
    })
  }
  if (member) {
    const { id, ids } = member
    const named = { member: id, count: ids.length }
    const counted = isCounted(ids)
    parts.push({
      id: 'member',
      text: t(
        counted ? 'ensembles.memberOfShort' : 'ensembles.memberShort',
        named,
      ),
      label: t(counted ? 'ensembles.memberOf' : 'ensembles.memberName', named),
    })
  }
  if (hasTaskRun) {
    parts.push({
      id: 'taskRun',
      icon: 'mdi-chart-box-multiple',
      label: t('wms.showTaskRuns'),
    })
  }
  return parts
}

/** Whether the members are 1 up to their number, so that "3 of 50" is true */
function isCounted(ids: string[]): boolean {
  const numbers = new Set(ids.map(Number))
  return ids.every((_, index) => numbers.has(index + 1))
}
