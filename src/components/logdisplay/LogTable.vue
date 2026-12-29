<template>
  <UiTable :table="table" virtualized aria-label="Log messages">
    <template #cell-level="{ row }">
      <UiIcon
        :name="logToIcon(row)"
        size="1.5em"
        class="tw:ms-2"
        :color="logToColor(row)"
        :label="t(levelToTitleKey(logToLevel(row)))"
      />
    </template>
    <template #cell-entryTime="{ row }">
      {{ toHumanReadableDateTime(row.entryTime) }}
    </template>
    <template #cell-actions="{ row }">
      <LogActionsMenu
        :log="row"
        :disseminations="systemDisseminations"
        :dissemination-status="disseminationStatus"
        @disseminate-log="(log, dis) => emit('disseminateLog', log, dis)"
      />
    </template>
  </UiTable>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTable, type ColumnDef } from '@tanstack/vue-table'
import { toHumanReadableDateTime } from '@/lib/date'
import {
  type LogMessage,
  levelToTitleKey,
  logToIcon,
  logToLevel,
  logToColor,
  type LogActionEmit,
  type LogDisseminationStatus,
} from '@/lib/log'
import { LogDisplayDisseminationAction } from '@deltares/fews-pi-requests'
import LogActionsMenu from '@/components/logdisplay/LogActionsMenu.vue'
import type { TaskRun } from '@/lib/taskruns'
import UiTable from '@/components/ui/table/UiTable.vue'
import { sortableTableFeatures } from '@/components/ui/table/features'

interface Props {
  logs: LogMessage[]
  taskRun?: TaskRun
  disseminations: LogDisplayDisseminationAction[]
  disseminationStatus: Record<string, LogDisseminationStatus>
}

const props = defineProps<Props>()
const { t } = useI18n()

const systemDisseminations = computed(() =>
  props.disseminations.filter((d) => d.systemLog),
)

const columns = computed<ColumnDef<typeof sortableTableFeatures, LogMessage>[]>(
  () => {
    const hasDisseminations = systemDisseminations.value.length
    const hasTopologyNodeId = props.logs.some((l) => l.topologyNodeId)
    const actionsColumn =
      hasDisseminations || hasTopologyNodeId
        ? [
            {
              id: 'actions',
              header: '',
              enableSorting: false,
            },
          ]
        : []
    return [
      { accessorKey: 'level', header: 'Level' },
      {
        id: 'entryTime',
        accessorFn: (item) => item.entryTime,
        header: 'Time',
        sortFn: 'datetime',
      },
      { accessorKey: 'text', header: 'Message' },
      ...actionsColumn,
    ]
  },
)

const table = useTable<typeof sortableTableFeatures, LogMessage>({
  features: sortableTableFeatures,
  columns,
  data: computed(() => props.logs),
})

const emit = defineEmits<LogActionEmit>()
</script>
