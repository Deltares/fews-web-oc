import { TaskStatus, TaskStatusCategory } from './types'

interface TaskStatusCategoryDefinition {
  category: TaskStatusCategory
  statuses: TaskStatus[]
}
const STATUS_CATEGORIES: TaskStatusCategoryDefinition[] = [
  {
    category: TaskStatusCategory.Pending,
    statuses: [TaskStatus.Pending],
  },
  {
    category: TaskStatusCategory.Running,
    statuses: [TaskStatus.Running],
  },
  {
    category: TaskStatusCategory.Completed,
    statuses: [
      TaskStatus.CompletedFullySuccessful,
      TaskStatus.Approved,
      TaskStatus.Amalgamated,
    ],
  },
  {
    category: TaskStatusCategory.PartlyCompleted,
    statuses: [
      TaskStatus.CompletePartlySuccessful,
      TaskStatus.ApprovedPartlySuccessful,
      TaskStatus.PartlyCompleted,
    ],
  },
  {
    category: TaskStatusCategory.Failed,
    statuses: [TaskStatus.Invalid, TaskStatus.Terminated, TaskStatus.Failed],
  },
] as const

const STATUS_CODES: Partial<Record<string, TaskStatus>> = {
  I: TaskStatus.Invalid,
  P: TaskStatus.Pending,
  T: TaskStatus.Terminated,
  R: TaskStatus.Running,
  F: TaskStatus.Failed,
  C: TaskStatus.CompletedFullySuccessful,
  D: TaskStatus.CompletePartlySuccessful,
  A: TaskStatus.Approved,
  B: TaskStatus.ApprovedPartlySuccessful,
}

export function getAllTaskStatusCategories(): TaskStatusCategory[] {
  return Object.values(TaskStatusCategory)
}

/** The locale key of a status or category, e.g. `taskStatus.partlyCompleted`. */
export function getTaskStatusLabelKey(
  status: TaskStatus | TaskStatusCategory,
): string {
  const key = status.replace(/ (\w)/g, (_, letter) => letter.toUpperCase())
  return `taskStatus.${key}`
}

export function getTaskStatusCategory(status: TaskStatus): TaskStatusCategory {
  const definition = STATUS_CATEGORIES.find((current) =>
    current.statuses.includes(status),
  )
  if (!definition) {
    throw new Error(
      `Task status "${status}" is not in any task status category.`,
    )
  }
  return definition.category
}

/** Whether a task run with this status does not change any more. */
export function isEndStatus(status: TaskStatus): boolean {
  const category = getTaskStatusCategory(status)
  return (
    category !== TaskStatusCategory.Pending &&
    category !== TaskStatusCategory.Running
  )
}

/** The status of a code of the task run status endpoint, if it has one. */
export function getTaskStatusForCode(
  code: string | null | undefined,
): TaskStatus | undefined {
  return code ? STATUS_CODES[code] : undefined
}

export function getExhaustiveTaskStatusCategories(
  statuses: TaskStatus[],
): TaskStatusCategory[] {
  const exhaustiveCategories: TaskStatusCategory[] = []
  for (const category of STATUS_CATEGORIES) {
    // If all statuses in this category are in the specified array, the category
    // is defined "complete" and included.
    if (category.statuses.every((status) => statuses.includes(status))) {
      exhaustiveCategories.push(category.category)
    }
  }
  return exhaustiveCategories
}

export function getTaskStatusesForCategories(
  selectedCategories: TaskStatusCategory[],
): TaskStatus[] {
  const categories = STATUS_CATEGORIES.filter((current) =>
    selectedCategories.includes(current.category),
  )
  return categories.flatMap((category) => category.statuses)
}

export function getIconForTaskStatus(
  status: TaskStatus,
  isCurrent = false,
): string {
  const category = getTaskStatusCategory(status)
  switch (category) {
    case TaskStatusCategory.Pending:
      return 'mdi-timer-cog'
    case TaskStatusCategory.Running:
      return 'mdi-spin mdi-cog'
    case TaskStatusCategory.Completed:
      return isCurrent ? 'mdi-check-circle' : 'mdi-check'
    case TaskStatusCategory.PartlyCompleted:
      return 'mdi-progress-check'
    case TaskStatusCategory.Failed:
      return 'mdi-alert-circle-outline'
  }
}

export function getColorForTaskStatus(status: TaskStatus, isCurrent = false) {
  const category = getTaskStatusCategory(status)
  switch (category) {
    case TaskStatusCategory.Pending:
      return 'info'
    case TaskStatusCategory.Running:
      return 'primary'
    case TaskStatusCategory.Completed:
      if (!isCurrent) return
      return 'success'
    case TaskStatusCategory.PartlyCompleted:
      if (!isCurrent) return 'grey-lighten-2'
      return 'light-green-lighten-3'
    case TaskStatusCategory.Failed:
      return 'error'
  }
}
