import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  toDateAbsDifferenceString,
  toDateRangeString,
  toHumanReadableDateTime,
  toShortHumanReadableDate,
} from '@/lib/date'
import { TaskStatus, type TaskRun } from '@/lib/taskruns'
import { useAvailableWhatIfTemplatesStore } from '@/stores/availableWhatIfTemplates'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'

/** The texts of a task run, for the cards in the task and forecast panels. */
export function useTaskRunDetails(taskRun: MaybeRefOrGetter<TaskRun>) {
  const { t } = useI18n()
  const workflows = useAvailableWorkflowsStore()
  const whatIfTemplates = useAvailableWhatIfTemplatesStore()

  const task = computed(() => toValue(taskRun))
  const workflow = computed(() => workflows.byId(task.value.workflowId))
  const whatIfTemplate = computed(() =>
    whatIfTemplates.byId(workflow.value?.whatIfTemplateId),
  )
  const workflowTitle = computed(
    () => workflow.value?.name ?? t('workflow.unknownWorkflow'),
  )
  const expectedRuntimeSeconds = computed(
    () => workflow.value?.expectedRuntimeSeconds ?? null,
  )
  const isRunning = computed(() => task.value.status === TaskStatus.Running)

  const timeZeroString = computed(() =>
    toHumanReadableDateTime(task.value.timeZeroTimestamp),
  )
  const shortTimeZeroString = computed(() =>
    toShortHumanReadableDate(task.value.timeZeroTimestamp),
  )

  const expectedCompletionTimeString = computed(() => {
    const { dispatchTimestamp } = task.value
    if (
      !isRunning.value ||
      expectedRuntimeSeconds.value === null ||
      dispatchTimestamp === null
    ) {
      return
    }
    return toHumanReadableDateTime(
      dispatchTimestamp + expectedRuntimeSeconds.value * 1000,
    )
  })

  const tableData = computed(() => {
    const {
      description,
      userId,
      taskRunId,
      outputStartTimestamp,
      outputEndTimestamp,
      dispatchTimestamp,
      completionTimestamp,
    } = task.value
    return [
      {
        columns: [
          { header: t('workflow.taskDescription'), value: description },
        ],
      },
      {
        columns: [
          {
            header: t('workflow.workflowDescription'),
            value: workflow.value?.description,
          },
        ],
      },
      {
        columns: [
          { header: t('workflow.user'), value: userId ?? t('workflow.noUser') },
          { header: t('workflow.taskRunId'), value: taskRunId },
        ],
      },
      { columns: [{ header: 'T0', value: timeZeroString.value }] },
      {
        columns: [
          {
            header: t('workflow.outputTimeSpan'),
            subHeader: toDateAbsDifferenceString(
              outputStartTimestamp,
              outputEndTimestamp,
            ),
            value: toDateRangeString(outputStartTimestamp, outputEndTimestamp),
          },
        ],
      },
      {
        columns: [
          {
            header: t('workflow.taskDuration'),
            subHeader: toDateAbsDifferenceString(
              dispatchTimestamp,
              completionTimestamp,
            ),
            value: toDateRangeString(dispatchTimestamp, completionTimestamp),
          },
        ],
      },
      {
        columns: [
          {
            header: t('workflow.expectedCompletionTime'),
            value: expectedCompletionTimeString.value,
          },
        ],
      },
    ]
  })

  return {
    workflowTitle,
    whatIfTemplate,
    expectedRuntimeSeconds,
    isRunning,
    timeZeroString,
    shortTimeZeroString,
    tableData,
  }
}
