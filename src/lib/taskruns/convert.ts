import {
  TaskRun as FewsPiTaskRun,
  WhatIfScenarioDescriptor,
} from '@deltares/fews-pi-requests'

import { TaskRun, TaskStatus } from './types'
import { isWhatIfRun } from './whatIf'

export function convertFewsPiTaskRunToTaskRun(
  taskRun: FewsPiTaskRun,
  whatIfScenario: WhatIfScenarioDescriptor | null = null,
): TaskRun {
  const timeZeroTimestamp = new Date(taskRun.time0).getTime()
  const dispatchTimestamp = taskRun.dispatchTime
    ? new Date(taskRun.dispatchTime).getTime()
    : null
  const completionTimestamp = taskRun.completionTime
    ? new Date(taskRun.completionTime).getTime()
    : null
  const outputStartTimestamp = taskRun.outputStartTime
    ? new Date(taskRun.outputStartTime).getTime()
    : null
  const outputEndTimestamp = taskRun.outputEndTime
    ? new Date(taskRun.outputEndTime).getTime()
    : null
  // Set null for undefined and empty descriptions.
  const description = taskRun.description ? taskRun.description : null
  const layerIds = taskRun.topologyAssociations?.layerIds
  return {
    taskRunId: taskRun.id,
    workflowId: taskRun.workflowId,
    userId: taskRun.user,
    fssId: taskRun.fssId ?? null,
    status: convertToTaskStatus(taskRun.status),
    description,
    timeZeroTimestamp,
    dispatchTimestamp,
    completionTimestamp,
    isCurrent: taskRun.current,
    outputStartTimestamp,
    outputEndTimestamp,
    whatIfScenario,
    ...(isWhatIfRun(taskRun) && { isWhatIf: true }),
    ...(layerIds?.length && { layerIds }),
  }
}

function isTaskStatus(status: string): status is TaskStatus {
  return Object.values(TaskStatus).includes(status as TaskStatus)
}

// Leaves out task runs that cannot be converted because of their status, such
// that one of them does not hide the other task runs.
export function filterKnownTaskStatus(
  taskRuns: FewsPiTaskRun[],
): FewsPiTaskRun[] {
  return taskRuns.filter((taskRun) => {
    if (isTaskStatus(taskRun.status)) return true
    console.warn(
      `Skipping task run "${taskRun.id}" with unknown status "${taskRun.status}".`,
    )
    return false
  })
}

export function convertToTaskStatus(status: string): TaskStatus {
  if (isTaskStatus(status)) {
    return status
  }
  throw new Error(`Invalid task status: "${status}".`)
}

export function convertTaskStatusToString(status: TaskStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1)
}
