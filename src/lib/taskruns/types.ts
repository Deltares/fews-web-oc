import { WhatIfScenarioDescriptor } from '@deltares/fews-pi-requests'

export enum TaskStatus {
  Invalid = 'invalid',
  Pending = 'pending',
  Terminated = 'terminated',
  Running = 'running',
  Failed = 'failed',
  CompletedFullySuccessful = 'completed fully successful',
  CompletePartlySuccessful = 'completed partly successful',
  Approved = 'approved',
  ApprovedPartlySuccessful = 'approved partly successful',
  Amalgamated = 'amalgamated',
  PartlyCompleted = 'partly completed',
}

export enum TaskStatusCategory {
  Pending = 'pending',
  Running = 'running',
  Completed = 'completed',
  PartlyCompleted = 'partly completed',
  Failed = 'failed',
}

export interface TaskRun {
  taskRunId: string
  workflowId: string
  fssId: string | null
  status: TaskStatus
  description: string | null
  timeZeroTimestamp: number
  dispatchTimestamp: number | null
  completionTimestamp: number | null
  userId: string | null
  isCurrent: boolean
  outputStartTimestamp: number | null
  outputEndTimestamp: number | null
  whatIfScenario: WhatIfScenarioDescriptor | null
  /** Only of a what-if run, also when its scenario is not looked up */
  isWhatIf?: boolean
  /** The map layers that the run made; absent when FEWS does not tell */
  layerIds?: string[]
}

export function isTaskStatus(value: string): value is TaskStatus {
  return Object.values(TaskStatus).includes(value as TaskStatus)
}

export function isTaskRun(value: unknown): value is TaskRun {
  return typeof value === 'object' && value !== null && 'taskRunId' in value
}
