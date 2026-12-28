import {
  createEnsemble,
  ensemble,
  type EnsembleInput,
  type EnsembleMark,
  type EnsembleStore,
  type TooltipEntryFormatter,
  type TooltipValueFormatter,
} from '@deltares/fews-web-oc-charts'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getStackedBarRows } from './barRows'

/** The members of the store: where a bar ends, and where it starts */
const TOP = 0
const BASE = 1
const MEMBERS = [{ id: 'top' }, { id: 'base' }]

const outlines = new WeakSet<object>()

/**
 * The outlines of the bars of one run, for each of its series. They are stacked
 * as filled bars are: up from zero, and down from it for negative values. The
 * hidden ones take no room.
 */
export function getOutlineRows(
  stack: ChartSeries[],
  resources: Record<string, Series>,
  isHidden: (item: ChartSeries) => boolean = () => false,
): EnsembleInput[] {
  const { x, start: _start, ...values } = getStackedBarRows(stack, resources)
  const up = x.map(() => 0)
  const down = x.map(() => 0)
  return stack.map((item, index) => {
    const top: number[] = []
    const base: number[] = []
    for (const [row, value] of values[`y${index}`].entries()) {
      const ends = value < 0 ? down : up
      base.push(Number.isFinite(value) ? ends[row] : Number.NaN)
      top.push(ends[row] + value)
      if (Number.isFinite(value) && !isHidden(item)) ends[row] += value
    }
    // The start of the first bar is not known, so as a filled one it has no
    // width. Without a row before it, it would get that of the second one.
    return x.length > 0
      ? {
          x: [x[0] - 1, ...x],
          members: [
            [Number.NaN, ...top],
            [Number.NaN, ...base],
          ],
        }
      : { x, members: [top, base] }
  })
}

/** For `handles.use`, which gives only the rows that are different */
export function createOutlineStore({ rows }: { rows: EnsembleInput }) {
  const store = createEnsemble(rows, {
    metadata: MEMBERS,
    precision: 'float64',
    // Its lowest and highest quantile are the lowest and highest member
    quantileMethod: 'r7',
  })
  let currentRows = rows
  return {
    store,
    update({ rows }: { rows?: Partial<EnsembleInput> }) {
      if (rows) {
        currentRows = { ...currentRows, ...rows }
        store.replace(currentRows)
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
}

/**
 * The options of the mark: a step line over the interval of each bar, which a
 * plain line of the library cannot draw. The halo keeps it apart from filled
 * bars of the same color. The light area reaches to zero, and so does the axis.
 */
export const getOutlineOptions = ({
  color,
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
  control: { member: TOP, stroke: color, width: 1.5, halo: 1 },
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

/** One row for an outline, with its name and value as that of a bar */
export const formatOutlineEntry: TooltipEntryFormatter = (
  _entry,
  { mark, part, markLabel },
) => {
  if (!outlines.has(mark)) return undefined
  return part?.part === 'control' ? { name: markLabel ?? ' ' } : null
}

/** The value of a bar that is on top of another one of its run */
export const formatOutlineValue: TooltipValueFormatter = (
  value,
  { mark, hit, defaultText },
) => {
  if (typeof value !== 'number' || !outlines.has(mark)) return defaultText
  const base = (mark as EnsembleMark).data.valueAt(BASE, hit.index)
  if (!base) return defaultText
  const digits = defaultText.split('.').at(1)?.length ?? 0
  return (value - base).toFixed(digits)
}
