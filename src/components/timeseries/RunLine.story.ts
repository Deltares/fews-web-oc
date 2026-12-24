import { defineComponent, h, ref } from 'vue'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import RunLine from './RunLine.vue'

const NOW = new Date('2026-12-24T18:20:00Z')
const HOUR = 3_600_000

function run(
  index: number,
  hoursOld: number,
  overrides: Partial<DisplayRun> = {},
): DisplayRun {
  return {
    key: `run-${index}`,
    index,
    taskRunId: `run-${index}`,
    workflowId: 'coastal',
    name: 'Coastal model',
    t0: new Date(NOW.getTime() - hoursOld * HOUR - 20 * 60_000),
    isCurrent: index === 1,
    ...overrides,
  }
}

const runsByCase: Record<string, DisplayRun[]> = {
  single: [run(1, 18)],
  nonCurrent: [run(2, 30)],
  two: [run(1, 18), run(2, 30)],
  twoCurrent: [run(1, 18), run(2, 30, { isCurrent: true })],
  // The runs between the newest and the oldest are current
  manyCurrent: [
    run(1, 18),
    run(3, 30, { isCurrent: true }),
    run(2, 126, { isCurrent: true }),
  ],
  many: [run(1, 18), run(3, 30), run(4, 42), run(2, 126)],
  // The task run is not known: no status, the module instance as name
  unknown: [
    run(1, 18, {
      taskRunId: undefined,
      workflowId: undefined,
      isCurrent: undefined,
      name: 'CoastalForecast',
    }),
  ],
  longName: [
    run(1, 18, {
      name: 'Coastal model with wind and waves, medium range, all ensemble members',
    }),
  ],
  // The series are still loading: the line keeps its place
  loading: [],
}

/** The run line of a time series window */
export const Line = defineComponent({
  props: {
    ...frameProps,
    case: { type: String, default: 'single' },
    width: { type: String, default: '780px' },
    newerRun: { type: Boolean, default: false },
  },
  setup(props) {
    const opened = ref(0)
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: { width: props.width, maxWidth: '100%' } }, [
          h(RunLine, {
            runs: runsByCase[props.case] ?? [],
            now: NOW,
            newerRun: props.newerRun
              ? { hint: 'Coastal model, T0 24 Dec 2026, 13:00 CET' }
              : null,
            onOpenTaskOverview: () => opened.value++,
          }),
        ]),
        h('output', { 'data-testid': 'opened' }, String(opened.value)),
      ])
  },
})

const story = (props: Record<string, unknown>) =>
  defineComponent({
    props: frameProps,
    setup: (frame) => () => h(Line, { ...frame, ...props }),
  })

export const Matrix = matrixOf(
  story({ newerRun: true, width: '100%' }),
  story({ case: 'many', width: '100%' }),
  story({ case: 'nonCurrent', width: '300px' }),
)
