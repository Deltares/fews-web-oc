import type { TaskRun as FewsPiTaskRun } from '@deltares/fews-pi-requests'

/** What FEWS adds for a what-if run, which the types do not have yet */
interface WhatIfRun {
  whatIfScenarioId?: string
  /** The name in the schema of the task runs */
  whatIfId?: string
  whatIfTemplateId?: string
}

/** The what-if scenario of a task run; undefined for any other run */
export function getWhatIfScenarioId(
  taskRun: FewsPiTaskRun & WhatIfRun,
): string | undefined {
  return taskRun.whatIfScenarioId || taskRun.whatIfId || undefined
}

/** A what-if run can also only name its template */
export function isWhatIfRun(taskRun: FewsPiTaskRun & WhatIfRun): boolean {
  return !!(getWhatIfScenarioId(taskRun) || taskRun.whatIfTemplateId)
}
