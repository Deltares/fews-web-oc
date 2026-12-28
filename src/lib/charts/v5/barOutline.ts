import {
  createEnsemble,
  type EnsembleInput,
} from '@deltares/fews-web-oc-charts'
import { getBarParts, type BarPart, type PlacedBars } from './barLayout'
import { setBarRows, type BarRowSources } from './barTooltip'

/** The members of the store */
const LINE = 0
const MEMBERS = [{ id: 'line' }, { id: 'zero' }, { id: 'top' }]

/** What each row is of, and its values for the members */
export interface OutlineRows extends BarRowSources {
  members: number[][]
}

/** The width of the sides of an outline, that no screen can show */
const SIDE = 1

/** An outline is at the edge of a bar, but over the interval of a whole one */
function toEdges({ from, to, ...bars }: PlacedBars): PlacedBars {
  const { x, start } = bars.rows
  const rooms = x.map((end, row) =>
    from[row] === start[row] && to[row] === end
      ? 0
      : Math.round(((to[row] - from[row]) * bars.padding) / 2),
  )
  return {
    ...bars,
    from: from.map((time, row) => time + rooms[row]),
    to: to.map((time, row) => time - rooms[row]),
  }
}

const outlines = new WeakMap<PlacedBars, OutlineRows>()

/**
 * The outline of the bars of a series: a line over each of them, with its sides
 * down to zero. Along zero the line says nothing, and it is over the low bars
 * there, so it is only there beside a bar that has no sides of its own.
 * The same object for the same bars.
 */
export function getOutlineRows(bars: PlacedBars): OutlineRows {
  const known = outlines.get(bars)
  if (known) return known
  const { rows } = bars
  const result = {
    x: [] as number[],
    values: [] as number[],
    times: [] as number[],
  }
  const line: number[] = []
  const zero: number[] = []
  const top: number[] = []
  const add = (x: number, row: number, lineY: number, y: number) => {
    result.x.push(x)
    result.values.push(rows.y[row] ?? Number.NaN)
    result.times.push(rows.x[row])
    line.push(lineY)
    zero.push(Number.isFinite(y) ? 0 : Number.NaN)
    top.push(y)
  }
  const parts = getBarParts(toEdges(bars))
  const isDrawn = (part: BarPart | undefined) =>
    !!part?.isBar && !!rows.y[part.row]
  for (const [index, { start, end, row, isBar }] of parts.entries()) {
    const next = parts[index + 1]
    if (index === 0) {
      // Without a row before it, the first one would get the width of the next
      add(Math.min(start, end - 1), row, Number.NaN, Number.NaN)
    }
    if (isBar) {
      const y = rows.y[row]
      const isBesideBar = isDrawn(parts[index - 1]) || isDrawn(next)
      add(end, row, y === 0 && !isBesideBar ? Number.NaN : y, y)
    } else if (next?.isBar && next.row === row) {
      add(end - SIDE, row, Number.NaN, 0)
      add(end, row, 0, 0)
    } else {
      add(start + SIDE, row, 0, 0)
      add(end, row, Number.NaN, 0)
    }
  }
  // Frozen, so `handles.use` does not look at each of its values
  const outline = Object.freeze({ ...result, members: [line, zero, top] })
  outlines.set(bars, outline)
  return outline
}

export function createOutlineStore({ rows }: { rows: OutlineRows }) {
  const toInput = ({ x, members }: OutlineRows): EnsembleInput => ({
    x,
    members,
  })
  const store = createEnsemble(toInput(rows), {
    metadata: MEMBERS,
    precision: 'float64',
    // Its lowest and highest quantile are the lowest and highest member
    quantileMethod: 'r7',
  })
  setBarRows(store, rows)
  return {
    store,
    update({ rows }: { rows?: OutlineRows }) {
      if (!rows) return
      setBarRows(store, rows)
      store.replace(toInput(rows))
    },
  }
}

export interface BarOutlineOptions {
  id: string
  y: string
  visible: boolean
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
