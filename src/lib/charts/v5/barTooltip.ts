import type {
  TooltipEntryContext,
  TooltipEntryOverride,
  TooltipMark,
} from '@deltares/fews-web-oc-charts'
import { bisectLeft } from 'd3'
import type { FormatNumber } from './useNumberFormat'

/**
 * What the rows of a store are of. There can be more than one for a bar, as the
 * room beside it has rows too, with zero as value and with other times.
 */
export interface BarRowSources {
  x: number[]
  /** The value of the bar, NaN for a missing one */
  values: number[]
  /** The time of that value */
  times: number[]
}

const sources = new WeakMap<object, BarRowSources>()

/** Of the store of the bars of a series */
export function setBarRows(store: object, { x, values, times }: BarRowSources) {
  sources.set(store, { x, values, times })
}

const getSources = (mark: TooltipMark) =>
  'data' in mark ? sources.get(mark.data) : undefined

/**
 * One row for a bar, with the value of its series also when the pointer is
 * beside it. Undefined for another mark, null for no row.
 */
export function formatBarEntry(
  { kind, mark, hit, markLabel }: TooltipEntryContext,
  getUnit: (markId: string) => string,
  formatNumber: FormatNumber,
): TooltipEntryOverride | null | undefined {
  const source = getSources(mark)
  if (!source) return undefined
  if (kind !== 'layer') return null
  const value = source.values[hit.index]
  if (value === undefined || !Number.isFinite(value)) return null
  const text = `${formatNumber(value)} ${getUnit(mark.id ?? '')}`.trim()
  return {
    name: markLabel,
    details: [{ key: 'value', text }],
  }
}

/** The time of the value that is drawn at `x`, which is that of another mark */
export function getBarTime(mark: TooltipMark, x: number): number {
  const source = getSources(mark)
  return source?.times[bisectLeft(source.x, x)] ?? x
}
