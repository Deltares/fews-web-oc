import {
  createEnsemble,
  ensemble,
  type EnsembleInput,
  type EnsembleMark,
  type EnsembleStore,
  type TooltipEntryContext,
  type TooltipEntryOverride,
} from '@deltares/fews-web-oc-charts'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getStackedBarRows } from './barRows'

/** The members of the store */
const LINE = 0
const MEMBERS = [{ id: 'line' }, { id: 'base' }, { id: 'top' }]

export interface OutlineRows extends EnsembleInput {
  /** The values of the series itself, which can be on top of another one */
  values: number[]
}

const ownValues = new WeakMap<EnsembleStore, number[]>()
const outlines = new WeakSet<object>()

/** Zero, with no bar beside it of which the line has to go down */
function isEmptyRow(values: number[], row: number) {
  return [row - 1, row, row + 1].every((index) => !values[index])
}

/**
 * The outlines of the bars of one run, for each of its series. They are stacked
 * as filled bars are: up from zero, and down from it for negative values. The
 * hidden ones take no room.
 */
export function getOutlineRows(
  stack: ChartSeries[],
  resources: Record<string, Series>,
  isHidden: (item: ChartSeries) => boolean = () => false,
): OutlineRows[] {
  const { x, start: _start, ...rows } = getStackedBarRows(stack, resources)
  const up = x.map(() => 0)
  const down = x.map(() => 0)
  // The start of the first bar is not known, so as a filled one it has no width.
  // Without a row before it, it would get that of the second one.
  const times = x.length > 0 ? [x[0] - 1, ...x] : x
  const pad = (values: number[]) =>
    x.length > 0 ? [Number.NaN, ...values] : values
  return stack.map((item, index) => {
    const values = rows[`y${index}`]
    const top: number[] = []
    const base: number[] = []
    for (const [row, value] of values.entries()) {
      const ends = value < 0 ? down : up
      base.push(Number.isFinite(value) ? ends[row] : Number.NaN)
      top.push(ends[row] + value)
      if (Number.isFinite(value) && !isHidden(item)) ends[row] += value
    }
    // Along zero the line says nothing, and it is over the low bars there
    const line = top.map((value, row) =>
      isEmptyRow(values, row) ? Number.NaN : value,
    )
    return {
      x: times,
      members: [pad(line), pad(base), pad(top)],
      values: pad(values),
    }
  })
}

/** For `handles.use`, which gives only the rows that are different */
export function createOutlineStore({ rows }: { rows: OutlineRows }) {
  const { values, ...input } = rows
  const store = createEnsemble(input, {
    metadata: MEMBERS,
    precision: 'float64',
    // Its lowest and highest quantile are the lowest and highest member
    quantileMethod: 'r7',
  })
  ownValues.set(store, values)
  let currentRows = rows
  return {
    store,
    update({ rows }: { rows?: Partial<OutlineRows> }) {
      if (rows) {
        currentRows = { ...currentRows, ...rows }
        const { values, ...input } = currentRows
        ownValues.set(store, values)
        store.replace(input)
      }
    },
  }
}

export interface BarOutlineOptions {
  id: string
  y: string
  label: string
  legendGroup: string | undefined
  color: string | undefined
  dash: string | undefined
  /** Room between the line and what is under it, in pixels */
  halo: number
}

/**
 * The options of the mark: a step line over the interval of each bar, which a
 * plain line of the library cannot draw. The halo keeps it apart from filled
 * bars of the same color. The light area reaches to zero, and so does the axis.
 */
export const getOutlineOptions = ({
  color,
  dash,
  halo,
  ...options
}: BarOutlineOptions) => ({
  ...options,
  x: 'x',
  visible: true,
  renderer: 'svg' as const,
  curve: 'step-before' as const,
  members: false as const,
  spread: {
    bands: [[0, 100]] as [number, number][],
    fill: color,
    opacity: 0.12,
  },
  median: false as const,
  mean: false as const,
  control: {
    member: LINE,
    stroke: color,
    width: 1.5,
    halo,
    strokeDasharray: dash,
  },
  exceedance: false as const,
})

export function createOutlineMark(
  store: EnsembleStore,
  options: ReturnType<typeof getOutlineOptions>,
): EnsembleMark {
  const mark = ensemble(store, options)
  outlines.add(mark)
  return mark
}

/**
 * One row for an outline, as that of a bar: with the value of the series itself
 * and not where its bar ends. Undefined for another mark.
 */
export function formatOutlineEntry(
  { kind, mark, hit, markLabel }: TooltipEntryContext,
  getUnit: (markId: string) => string,
): TooltipEntryOverride | null | undefined {
  if (!outlines.has(mark)) return undefined
  if (kind !== 'ensemble') return null
  const value = ownValues.get((mark as EnsembleMark).data)?.[hit.index]
  if (value === undefined || !Number.isFinite(value)) return null
  const text = `${value} ${getUnit(mark.id ?? '')}`.trim()
  return { name: markLabel ?? ' ', details: [{ key: 'value', text }] }
}
