import { useI18n } from 'vue-i18n'

import { toHumanReadableDateTime, toShortHumanReadableDate } from '@/lib/date'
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

  /**
   * The names of runs that are listed together, by id. Runs of one workflow,
   * T0 and description get their time of dispatch too.
   */
  function getRunNames(runs: readonly TaskRun[]): Map<string, string> {
    const names = new Map(runs.map((run) => [run.taskRunId, getRunName(run)]))
    addWhereAlike(names, runs, ({ dispatchTimestamp }) =>
      dispatchTimestamp
        ? t('workflow.dispatched', {
            time: toHumanReadableDateTime(dispatchTimestamp),
          })
        : undefined,
    )
    // Dispatched at the same moment, or not known when
    addWhereAlike(names, runs, (run) => run.taskRunId)
    return names
  }

  return { getWorkflowName, getWhatIfName, getRunName, getRunNames }
}

/** Adds to each name that another run has too */
function addWhereAlike(
  names: Map<string, string>,
  runs: readonly TaskRun[],
  getAddition: (run: TaskRun) => string | undefined,
) {
  const counts = new Map<string, number>()
  for (const name of names.values()) {
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  for (const run of runs) {
    const name = names.get(run.taskRunId)!
    const addition = counts.get(name)! > 1 ? getAddition(run) : undefined
    if (addition) names.set(run.taskRunId, `${name}, ${addition}`)
  }
}
