import { defineComponent, h } from 'vue'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import type { LoadState } from '@/lib/charts/v5/levelReport'
import type { RunValues } from '@/lib/charts/v5/runComparison'
import { compareManyRuns } from '@/lib/charts/v5/runsComparison'
import type { NamedRun } from '@/services/useRunComparison'
import RunComparisonNote from './RunComparisonNote.vue'

const HOUR = 3_600_000
const T0 = Date.UTC(2026, 11, 28, 12)
const END = 120

interface RunOptions {
  peak: number
  /** Hours after the T0 of the first run */
  peakAt: number
  end?: number
  /** The last hours stay as high as it is then */
  flat?: number
  name?: string
  state?: LoadState
}

/** Rises to a peak, and falls after it */
function createRun(index: number, options: RunOptions): RunValues {
  const { peak, peakAt, end = END, flat = 0, state = 'loaded' } = options
  const first = -12 * index
  const length = end - first + 1
  return {
    t0: new Date(T0 + first * HOUR),
    step: HOUR,
    data: Array.from({ length: state === 'loaded' ? length : 0 }, (_, step) => {
      const hour = first + step
      const distance = (Math.min(hour, end - flat) - peakAt) / 20
      const y = 200 + (peak - 200) * Math.exp(-(distance ** 2))
      return {
        x: new Date(T0 + hour * HOUR),
        y: Number(y.toFixed(1)),
        flag: '0',
      }
    }),
  }
}

const three: RunOptions[] = [
  { peak: 512, peakAt: 40 },
  { peak: 468, peakAt: 46 },
  { peak: 545, peakAt: 34 },
]
const levels = [
  { value: 390, names: ['High'] },
  { value: 520, names: ['Very high'] },
  { value: 900, names: ['Extreme'] },
]

const dates = ['28 Dec, 12:00', '28 Dec, 00:00', '27 Dec, 12:00']
const moreDates = ['27 Dec, 00:00', '26 Dec, 12:00', '26 Dec, 00:00']

function getState(runs: RunOptions[], manyLevels = false) {
  const all = manyLevels
    ? Array.from({ length: 9 }, (_, index) => ({
        value: 240 + 30 * index,
        names: [`Warning level ${index + 1}`],
      }))
    : levels
  return {
    type: 'several' as const,
    unit: 'm³/s',
    hasOtherModels: runs.some(({ name }) => name),
    runs: runs.map(({ name, state = 'loaded' }, index): NamedRun => {
      const number = `[${index + 1}]`
      const date = [...dates, ...moreDates][index]
      return {
        name: number,
        title: [number, date, name].filter(Boolean).join(' '),
        state,
      }
    }),
    comparison: compareManyRuns({
      runs: runs.map((run, index) => createRun(index, run)),
      levels: all,
      periodEnd: new Date(T0 + END * HOUR),
    })!,
  }
}

const states = {
  three: getState(three),
  /** The second one has its highest value at its end */
  rising: getState([three[0], { peak: 468, peakAt: 60, end: 50 }, three[2]]),
  /** The second one does not fall yet, and the values of the first failed */
  flat: getState([
    { ...three[0], state: 'failed' },
    { peak: 468, peakAt: 60, end: 50, flat: 4 },
    three[2],
    { peak: 505, peakAt: 40 },
  ]),
  /** As after a zoom to the time before the peak */
  allRising: getState(three.map((run) => ({ ...run, end: 30 }))),
  unknown: getState([
    ...three,
    { ...three[0], state: 'loading' },
    { ...three[0], state: 'failed' },
  ]),
  six: getState([
    ...three,
    { peak: 420, peakAt: 52, end: 100 },
    { peak: 505, peakAt: 40 },
    { peak: 512, peakAt: 40 },
  ]),
  otherModels: getState([
    { ...three[0], name: 'Example river model' },
    { ...three[1], name: 'Example river model' },
    { ...three[2], name: 'What-if 28 Dec, other model' },
  ]),
  /** Without columns for levels, so the table is narrow */
  low: getState(three.map((run) => ({ ...run, peak: run.peak - 200 }))),
  manyLevels: getState(three, true),
}

/** Three or more runs of a series, each in a row of a table */
export const States = defineComponent({
  props: { ...frameProps, width: { type: String, default: '900px' } },
  setup: (props) => () =>
    frame(props as FrameProps, () =>
      Object.entries(states).map(([name, state]) =>
        h(
          'div',
          {
            'data-testid': name,
            style: {
              width: props.width,
              maxWidth: '100%',
              marginBottom: '12px',
            },
          },
          h(RunComparisonNote, {
            state,
            choices: name === 'six' ? choices : [],
            choice: choices[0].value,
            hasEnsembles: name === 'six',
          }),
        ),
      ),
    ),
})

const choices = ['Discharge north', 'Water level north'].map((label) => ({
  value: label,
  label,
}))

export const Matrix = matrixOf(States)
