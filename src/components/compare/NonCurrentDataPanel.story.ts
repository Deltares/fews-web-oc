import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { defineComponent, h, ref } from 'vue'

import NonCurrentDataPanel from './NonCurrentDataPanel.vue'
import { storyTaskRun } from '@/components/tasks/taskRunStoryFixtures'
import { configManager } from '@/services/application-config'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useTaskRunsStore } from '@/stores/taskRuns'

/**
 * The panel with one run picked earlier, as a copy that says it is not
 * current. The test answers the requests.
 */
export const Picked = defineComponent(() => {
  const baseUrl = `${window.location.origin}/test-fews`
  configManager.update({ VITE_FEWS_WEBSERVICES_URL: baseUrl })
  provideHostWebserviceContext({
    getBaseUrl: () => baseUrl,
    getAuthorizationHeaders: () => Promise.resolve(new Headers()),
  })
  provideHostRefreshContext({ systemTick: ref<Date>() })
  const taskRuns = useTaskRunsStore()
  taskRuns.clearSelectedTaskRuns()
  taskRuns.toggleTaskRun(
    storyTaskRun({ taskRunId: 'picked', description: 'Picked earlier' }),
  )

  // As in the app, the workflows are there when the panel is opened
  const workflows = useAvailableWorkflowsStore()
  const isReady = ref(false)
  void workflows.waitForFetch().then(() => (isReady.value = true))

  return () =>
    h('div', [
      h('div', { style: 'width: 420px; height: 400px' }, [
        isReady.value ? h(NonCurrentDataPanel) : null,
      ]),
      h('output', taskRuns.selectedTaskRunIds.join(',') || 'none'),
    ])
})
