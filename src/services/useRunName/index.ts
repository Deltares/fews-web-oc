import { useI18n } from 'vue-i18n'

import { toShortHumanReadableDate } from '@/lib/date'
import type { TaskRun } from '@/lib/taskruns'
import { useAvailableWhatIfTemplatesStore } from '@/stores/availableWhatIfTemplates'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'

/**
 * What a picked run is called, the same in the panel and on the map: its
 * workflow and T0, and what sets it apart from another run of these.
 */
export function useRunName() {
  const { t } = useI18n()
  const workflows = useAvailableWorkflowsStore()

  function getWorkflowName(run: TaskRun): string {
    return workflows.byId(run.workflowId)?.name ?? t('workflow.unknownWorkflow')
  }

  /** "What-if · name of the template"; nothing for any other run */
  function getWhatIfName(run: TaskRun): string | undefined {
    if (!run.isWhatIf && !run.whatIfScenario) return
    const templateId = workflows.byId(run.workflowId)?.whatIfTemplateId
    // Only asked for where there is a what-if run to name
    const template = useAvailableWhatIfTemplatesStore().byId(templateId)?.name
    return [t('runNotice.whatIf'), template].filter(Boolean).join(' · ')
  }

  /** In one line, for the name of a control */
  function getRunName(run: TaskRun): string {
    return [
      getWorkflowName(run),
      `T0 ${toShortHumanReadableDate(run.timeZeroTimestamp)}`,
      getWhatIfName(run),
      run.description,
    ]
      .filter(Boolean)
      .join(', ')
  }

  return { getWorkflowName, getWhatIfName, getRunName }
}
