import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { defineComponent, h, ref, type PropType } from 'vue'

import NonCurrentDataPanel from './NonCurrentDataPanel.vue'
import { storyTaskRun } from '@/components/tasks/taskRunStoryFixtures'
import UiThemeProvider from '@/components/ui/theme/UiThemeProvider.vue'
import TaskRunControl from '@/components/wms/TaskRunControl.vue'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import type { TaskRun } from '@/lib/taskruns'
import { configManager } from '@/services/application-config'
import { useTaskRunSelection } from '@/services/useTaskRunSelection'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useShownRunsStore } from '@/stores/shownRuns'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import { useTaskRunsStore } from '@/stores/taskRuns'

/** The requests of the panel, which the test answers */
function provideFews() {
  const baseUrl = `${window.location.origin}/test-fews`
  configManager.update({ VITE_FEWS_WEBSERVICES_URL: baseUrl })
  provideHostWebserviceContext({
    getBaseUrl: () => baseUrl,
    getAuthorizationHeaders: () => Promise.resolve(new Headers()),
  })
  provideHostRefreshContext({ systemTick: ref<Date>() })
}

/** As in the app, the workflows are there when the panel is opened */
function useWorkflowsReady() {
  const workflows = useAvailableWorkflowsStore()
  const isReady = ref(false)
  void workflows.waitForFetch().then(() => (isReady.value = true))
  return isReady
}

/**
 * The panel with one run picked earlier, as a copy that says it is not
 * current. The test answers the requests.
 */
export const Picked = defineComponent(() => {
  provideFews()
  const taskRuns = useTaskRunsStore()
  taskRuns.clearSelectedTaskRuns()
  taskRuns.toggleTaskRun(
    storyTaskRun({ taskRunId: 'picked', description: 'Picked earlier' }),
  )
  const isReady = useWorkflowsReady()

  return () =>
    h('div', [
      h('div', { style: 'width: 420px; height: 400px' }, [
        isReady.value ? h(NonCurrentDataPanel) : null,
      ]),
      h('output', taskRuns.selectedTaskRunIds.join(',') || 'none'),
    ])
})

/**
 * The panel with the runs that are picked, and with `map` also the control of
 * a map that shows them. The test answers the requests.
 */
export const Runs = defineComponent({
  props: {
    picked: {
      type: Array as PropType<Partial<TaskRun>[]>,
      default: () => [],
    },
    /** The numbers that open charts give the runs */
    numbers: {
      type: Array as PropType<[string, number][]>,
      default: () => [],
    },
    /** The colors that FEWS gives the runs, the last one first */
    colors: {
      type: Array as PropType<string[]>,
      default: () => ['#2e7d32', '#ffa000', '#8e24aa', '#00838f', '#c62828'],
    },
    map: Boolean,
    /** The theme of the base map, that of the page without; a button changes it */
    mapTheme: { type: String as PropType<'light' | 'dark'> },
    width: { type: Number, default: 400 },
    height: { type: Number, default: 640 },
    locale: { type: String, default: 'en-GB' },
  },
  setup(props) {
    void setI18nLanguage(i18n, props.locale)
    provideFews()
    const taskRuns = useTaskRunsStore()
    const colors = useTaskRunColorsStore()
    taskRuns.clearSelectedTaskRuns()
    colors.clearColors()
    colors.colors = props.colors
    for (const overrides of props.picked) {
      const run = storyTaskRun(overrides)
      taskRuns.toggleTaskRun(run)
      colors.assignColor(run.taskRunId)
    }
    useShownRunsStore().setRuns('story', props.numbers)

    const mapRunId = ref<string>()
    const mapTheme = ref(props.mapTheme)
    const selection = props.map ? useTaskRunSelection(mapRunId) : undefined
    const isReady = useWorkflowsReady()

    return () =>
      h('div', { style: 'display: flex; flex-wrap: wrap; gap: 16px' }, [
        h(
          'div',
          {
            'data-testid': 'panel',
            style: `width: ${props.width}px; height: ${props.height}px; border: 1px solid var(--ui-border)`,
          },
          [isReady.value ? h(NonCurrentDataPanel) : null],
        ),
        selection
          ? h(UiThemeProvider, { theme: mapTheme.value }, () => [
              mapTheme.value &&
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () =>
                      (mapTheme.value =
                        mapTheme.value === 'dark' ? 'light' : 'dark'),
                  },
                  'Other base map',
                ),
              h(TaskRunControl, {
                taskRunId: mapRunId.value,
                'onUpdate:taskRunId': (id: string | undefined) =>
                  (mapRunId.value = id),
                onToggle: selection.toggleTaskRun,
              }),
              h(
                'output',
                { 'data-testid': 'map-run' },
                mapRunId.value ?? 'current',
              ),
            ])
          : null,
      ])
  },
})
