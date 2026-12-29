import { computed, defineComponent, h, onBeforeUnmount, ref } from 'vue'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import type { MissingPick } from '@/lib/runs/missingPicks'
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
  // Two runs that would have the same index have none
  twoNoIndex: [
    run(1, 18, { index: undefined }),
    run(2, 30, { index: undefined }),
  ],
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

const missingByCase: Record<string, MissingPick[]> = {
  gone: [{ taskRunId: 'mc0:7', reason: 'gone' }],
  several: [
    { taskRunId: 'mc0:7', reason: 'gone' },
    { taskRunId: 'mc0:8', reason: 'failed' },
    {
      taskRunId: 'mc0:9',
      reason: 'noData',
      run: {
        taskRunId: 'mc0:9',
        workflowId: 'coastal',
        timeZeroTimestamp: NOW.getTime() - 30 * HOUR,
      } as MissingPick['run'],
    },
  ],
}

/** The run line of a time series window */
export const Line = defineComponent({
  props: {
    ...frameProps,
    case: { type: String, default: 'single' },
    width: { type: String, default: '780px' },
    newerRun: { type: Boolean, default: false },
    /** Long names of workflows, as some configurations have */
    longNames: { type: Boolean, default: false },
    locale: { type: String, default: 'en-GB' },
    /** The display has series of more runs than the line shows */
    severalRuns: { type: Boolean, default: false },
    /** Picked runs that the display does not show */
    missing: { type: String, default: undefined },
  },
  setup(props) {
    const opened = ref(0)
    // Also for the default: the language of an earlier story stays otherwise
    void setI18nLanguage(i18n, props.locale)
    // A test sends this for a minute that passes and series that are
    // loaded again: the runs are the same, as new objects
    const minutes = ref(0)
    const tick = () => minutes.value++
    globalThis.addEventListener('run-line-story-tick', tick)
    onBeforeUnmount(() =>
      globalThis.removeEventListener('run-line-story-tick', tick),
    )
    const now = computed(() => new Date(NOW.getTime() + minutes.value * 60_000))
    const runs = computed(() =>
      (minutes.value >= 0 ? (runsByCase[props.case] ?? []) : []).map((item) =>
        props.longNames
          ? {
              ...item,
              name: `Coastal model with wind and waves, medium range ${item.index}`,
            }
          : { ...item },
      ),
    )
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: { width: props.width }, 'data-testid': 'width' }, [
          h(RunLine, {
            runs: runs.value,
            missingPicks: missingByCase[props.missing ?? ''],
            now: now.value,
            severalRuns: props.severalRuns,
            newerRun: props.newerRun
              ? { hint: 'Coastal model, T0 24 Dec 2026, 13:00 CET' }
              : null,
            onOpenTaskOverview: () => opened.value++,
          }),
        ]),
        h('output', { 'data-testid': 'opened' }, String(opened.value)),
        h('output', { 'data-testid': 'minutes' }, String(minutes.value)),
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
