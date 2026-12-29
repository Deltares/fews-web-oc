import {
  computed,
  defineAsyncComponent,
  defineComponent,
  h,
  onUnmounted,
  ref,
  watchEffect,
  type PropType,
  type VNode,
} from 'vue'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import NonCurrentDataPanel from '@/components/compare/NonCurrentDataPanel.vue'
import TaskRunControl from '@/components/wms/TaskRunControl.vue'
import type { RunComparison, RunMaximum } from '@/lib/charts/v5/runComparison'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { setThemeSetting } from '@/services/useTheme'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { configManager } from '@/services/application-config'
import {
  useDisplayConfig,
  useDisplayConfigFilter,
} from '@/services/useDisplayConfig'
import type { PreviousRunState } from '@/services/usePreviousRun'
import type { NamedRun, RunComparisonState } from '@/services/useRunComparison'
import type { TaskRun } from '@/lib/taskruns'
import { useTaskRunSelection } from '@/services/useTaskRunSelection'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import { useTaskRunsStore } from '@/stores/taskRuns'
import { useUserSettingsStore } from '@/stores/userSettings'
import RunComparisonNote from './RunComparisonNote.vue'

const TimeSeriesWindowComponent = defineAsyncComponent(
  () => import('./TimeSeriesWindowComponent.vue'),
)

/**
 * A window with the display that the web service gives for a filter and a
 * location. The test answers all requests, so also those for another run.
 */
export const Window = defineComponent({
  props: {
    ...frameProps,
    width: { type: String, default: '900px' },
    height: { type: String, default: '560px' },
    engine: { type: String, default: 'v5' },
    locale: { type: String, default: 'en-GB' },
    /** The display of a node in place of that of a filter */
    node: { type: Boolean, default: false },
    /** The task runs that the user picked */
    picked: { type: Array as PropType<string[]>, default: () => [] },
    /** The colors that FEWS gives the picked runs, the last one first */
    colors: { type: Array as PropType<string[]>, default: () => [] },
    /** Beside the panel with the runs, and the control of a map */
    panel: { type: Boolean, default: false },
  },
  setup(props) {
    const taskRunsStore = useTaskRunsStore()
    taskRunsStore.clearSelectedTaskRuns()
    // Also for the default: the language of an earlier story stays otherwise
    void setI18nLanguage(i18n, props.locale)
    watchEffect(() =>
      setThemeSetting(props.theme === 'dark' ? 'dark' : 'light'),
    )
    onUnmounted(() => setThemeSetting('auto'))
    const baseUrl = `${window.location.origin}/test-fews`
    configManager.update({ VITE_FEWS_WEBSERVICES_URL: baseUrl })
    provideHostWebserviceContext({
      getBaseUrl: () => baseUrl,
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    provideHostRefreshContext({ systemTick: ref<Date>() })
    const colors = useTaskRunColorsStore()
    colors.clearColors()
    colors.colors = props.colors
    const mapRunId = ref<string>()
    const { toggleTaskRun } = useTaskRunSelection(mapRunId)
    for (const taskRunId of props.picked) {
      taskRunsStore.toggleTaskRun({ taskRunId } as TaskRun)
      colors.assignColor(taskRunId)
    }
    const isPanelReady = ref(false)
    if (props.panel) {
      void useAvailableWorkflowsStore()
        .waitForFetch()
        .then(() => (isPanelReady.value = true))
    }
    const userSettings = useUserSettingsStore()
    const engine = userSettings.get('charts.engine')
    if (engine?.type === 'oneOfMultiple') {
      userSettings.add({ ...engine, value: props.engine })
    }
    const settings = getDefaultSettings().charts
    settings.general.toolBar = 'true'
    settings.general.startPanel = 'timeSeriesChart'
    settings.verticalProfileChart.enabled = false

    const locationIds = ref('north')
    const refreshes = ref(0)
    const filter = computed(() => ({
      filterId: 'forecasts',
      locationIds: locationIds.value,
      // Another object, so the display is asked again
      ...(refreshes.value > 0 ? { useDisplayUnits: true } : {}),
    }))
    const picks = () => taskRunsStore.selectedTaskRunIds
    const { displayConfig } = props.node
      ? useDisplayConfig(baseUrl, { nodeId: 'coast' }, 'station', picks)
      : useDisplayConfigFilter(baseUrl, filter, picks)

    const button = (text: string, onClick: () => void) =>
      h('button', { type: 'button', onClick }, text)
    const box = {
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      width: '380px',
      height: props.height,
    }
    // The charts stand on the same surface as in the app
    const beside = {
      display: 'flex',
      gap: '12px',
      '--canvas-fill': 'var(--ui-surface)',
    }
    const panel = () =>
      h('div', { style: box }, [
        h(
          'div',
          { style: { flex: '1', minHeight: '0' }, 'data-testid': 'panel' },
          isPanelReady.value ? h(NonCurrentDataPanel) : undefined,
        ),
        h('div', { 'data-testid': 'map' }, [
          h(TaskRunControl, {
            taskRunId: mapRunId.value,
            'onUpdate:taskRunId': (id: string | undefined) =>
              (mapRunId.value = id),
            onToggle: toggleTaskRun,
          }),
        ]),
      ])
    const besidePanel = (content: VNode) =>
      props.panel ? h('div', { style: beside }, [panel(), content]) : content
    return () =>
      frame(props as FrameProps, () => [
        button('Other location', () => (locationIds.value = 'south')),
        button('Ask again', () => refreshes.value++),
        besidePanel(
          h('div', { style: { height: props.height, width: props.width } }, [
            displayConfig.value &&
              h(TimeSeriesWindowComponent, {
                settings,
                displayConfig: displayConfig.value,
                elevationChartDisplayconfig: null,
                informationContent: '',
              }),
          ]),
        ),
      ])
  },
})

const HOUR = 3_600_000
const start = Date.UTC(2026, 11, 26, 8)
const at = (hours: number) => start + hours * HOUR
const maximum = (
  max: number,
  hours: number,
  options: Partial<RunMaximum> = {},
): RunMaximum => ({
  max,
  maxTime: at(hours),
  hasGaps: false,
  isRising: false,
  ...options,
})
const comparison: RunComparison = {
  start: at(0),
  end: at(196),
  levels: [
    {
      levels: [{ value: 390, names: ['High'] }],
      current: { type: 'from', time: at(124) },
      previous: { type: 'from', time: at(194) },
      difference: -70 * HOUR,
    },
    {
      levels: [
        { value: 520, names: ['Very high'] },
        { value: 600, names: ['Highest known'] },
      ],
      current: { type: 'below' },
      previous: { type: 'below' },
    },
  ],
  current: maximum(491.54, 191),
  previous: maximum(422.18, 180),
  difference: { value: 69.36, time: 11 * HOUR },
}
const run = (name: string, title: string): NamedRun => ({
  name,
  title: `${name} ${title}`,
  state: 'loaded',
})
const two = (options: Partial<RunComparison> = {}): RunComparisonState => ({
  type: 'two',
  runs: [run('[1]', '26 Dec, 08:00'), run('[2]', '25 Dec, 09:00')],
  unit: 'm³/s',
  comparison: { ...comparison, ...options },
})

const states: Record<string, RunComparisonState | PreviousRunState> = {
  ready: two(),
  rising: two({
    current: maximum(491.54, 191),
    previous: maximum(422.18, 196, { isRising: true, endsAt: at(196) }),
    difference: undefined,
  }),
  laterLevel: two({
    levels: [
      {
        levels: [{ value: 390, names: ['High'] }],
        current: { type: 'later', time: at(210) },
        previous: { type: 'below' },
      },
    ],
    current: maximum(380, 196, { later: { max: 530, maxTime: at(215) } }),
    previous: maximum(350, 180),
    difference: undefined,
  }),
  imprecise: two({
    current: maximum(491.54, 191, {
      hasGaps: true,
      later: { max: 530, maxTime: at(210) },
    }),
    difference: undefined,
    imprecision: 5 * HOUR,
  }),
  withoutLevels: two({ levels: [] }),
  manyLevels: two({
    levels: Array.from({ length: 14 }, (_, index) => ({
      levels: [
        { value: 300 + 10 * index, names: [`Warning level ${index + 1}`] },
      ],
      current: { type: 'from', time: at(100 + index) },
      previous: { type: 'fromStart' },
    })),
  }),
  searching: { type: 'searching' },
  failed: { type: 'failed' },
  none: { type: 'none' },
  unknownRun: { type: 'unknownRun' },
  newerRun: { type: 'newerRun' },
  notInDisplay: { type: 'notInDisplay' },
  notInRun: { type: 'notInRun', series: 'Water level Forecast' },
  choice: { type: 'choice' },
}

const choices = [
  'Discharge station north Forecast',
  'Water level Forecast',
].map((label) => ({ value: label, label }))

/** The text below the charts in each of its states */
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
              height: name === 'manyLevels' ? '300px' : undefined,
              marginBottom: '12px',
            },
          },
          h(RunComparisonNote, {
            state,
            choices: name === 'imprecise' || name === 'choice' ? choices : [],
            choice: choices[0].value,
            hasEnsembles: name === 'imprecise',
          }),
        ),
      ),
    ),
})

export const Matrix = matrixOf(States)
