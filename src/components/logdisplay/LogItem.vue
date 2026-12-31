<template>
  <template v-if="log.type === 'system'">
    <TaskRunItem
      v-model:expanded="expanded"
      :title="getTitleForLog(log, userName)"
      :entryTime="log.entryTime"
      :taskRun="taskRun"
      :logs="logs"
      class="tw:mt-2"
    >
      <template #expansion="{ logs: slotLogs, taskRun: slotTaskRun }">
        <LogDetails
          v-if="expanded"
          :logs="slotLogs"
          :taskRun="slotTaskRun"
          :disseminations="disseminations"
          :disseminationStatus="disseminationStatus"
          :userName="userName"
          @disseminate-log="(log, dis) => emit('disseminateLog', log, dis)"
          @edit-log="emit('editLog', $event)"
          @delete-log="emit('deleteLog', $event)"
          v-bind="$attrs"
        />
      </template>
    </TaskRunItem>
  </template>
  <LogMessageItem
    v-if="log.type === 'manual' && noteGroup"
    class="tw:mt-2"
    :noteGroup="noteGroup"
    :log="log"
    :userName="userName"
    :disseminations="disseminations"
    :disseminationStatus="disseminationStatus"
    @disseminate-log="(log, dis) => emit('disseminateLog', log, dis)"
    @edit-log="emit('editLog', $event)"
    @delete-log="emit('deleteLog', $event)"
    @acknowledge-log="emit('acknowledgeLog', $event)"
    @unacknowledge-log="emit('unacknowledgeLog', $event)"
  />
</template>

<script setup lang="ts">
import LogMessageItem from '@/components/logdisplay/LogMessageItem.vue'
import TaskRunItem from './TaskRunItem.vue'
import LogDetails from './LogDetails.vue'
import type {
  ForecasterNoteGroup,
  LogDisplayDisseminationAction,
} from '@deltares/fews-pi-requests'
import {
  type LogActionEmit,
  type LogDisseminationStatus,
  type LogMessage,
  logToUser,
} from '@/lib/log'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { TaskRun } from '@/lib/taskruns'

const { t } = useI18n()

interface Props {
  userName: string
  noteGroup?: ForecasterNoteGroup
  logs: LogMessage[]
  taskRuns: TaskRun[]
  disseminations: LogDisplayDisseminationAction[]
  disseminationStatus: Record<string, LogDisseminationStatus>
}

const props = defineProps<Props>()
/** Of a task run: shows its messages */
const expanded = defineModel<boolean>('expanded', { default: false })
const availableWorkflows = useAvailableWorkflowsStore()

const taskRun = computed(() =>
  props.taskRuns.find(
    (taskRun) => taskRun.taskRunId === props.logs[0].taskRunId,
  ),
)

const log = computed(() => props.logs[0])

const emit = defineEmits<LogActionEmit>()

function getTitleForLog(log: LogMessage, userName: string) {
  const workflowId = props.taskRuns.find(
    (taskRun) => taskRun.taskRunId === log.taskRunId,
  )?.workflowId

  const workflow = workflowId ? availableWorkflows.byId(workflowId) : undefined
  return workflow?.name ?? logToUser(log, userName, t)
}
</script>
