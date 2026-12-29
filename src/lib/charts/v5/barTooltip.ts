import type {
  EnsembleMark,
  TooltipEntryContext,
  TooltipEntryOverride,
  TooltipMark,
} from '@deltares/fews-web-oc-charts'
import { bisectLeft } from 'd3'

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

/** Of the store of the bars or the outline of a series */
export function setBarRows(store: object, { x, values, times }: BarRowSources) {
  sources.set(store, { x, values, times })
}

const getSources = (mark: TooltipMark) =>
  'data' in mark ? sources.get(mark.data) : undefined

/**
 * One row for a bar or an outline, with the value of its series also when the
 * pointer is beside it. Undefined for another mark, null for no row.
 */
export function formatBarEntry(
  { kind, mark, hit, markLabel }: TooltipEntryContext,
  getUnit: (markId: string) => string,
): TooltipEntryOverride | null | undefined {
  const source = getSources(mark)
  if (!source) return undefined
  // An outline is an ensemble, which also has rows for its parts
  if (kind !== 'layer' && kind !== 'ensemble') return null
  const value = source.values[hit.index]
  if (value === undefined || !Number.isFinite(value)) return null
  const text = `${value} ${getUnit(mark.id ?? '')}`.trim()
  return {
    name: markLabel ?? (isEnsemble(mark) ? ' ' : undefined),
    details: [{ key: 'value', text }],
  }
}

const isEnsemble = (mark: TooltipMark): mark is EnsembleMark =>
  'data' in mark && 'members' in mark.data

/** The time of the value that is drawn at `x`, which is that of another mark */
export function getBarTime(mark: TooltipMark, x: number): number {
  const source = getSources(mark)
  return source?.times[bisectLeft(source.x, x)] ?? x
}
