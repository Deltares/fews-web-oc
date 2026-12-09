<template>
  <UiTable
    :table="table"
    virtualized
    :row-height="41"
    aria-label="Log messages"
  >
    <template #cell-level="{ row }">
      <UiIcon
        :name="logToIcon(row)"
        size="1.5em"
        class="ms-2"
        :color="logToColor(row)"
      />
    </template>
    <template #cell-entryTime="{ row }">
      {{ toHumanReadableDateTime(row.entryTime) }}
    </template>
    <template #cell-actions="{ row }">
      <v-menu
        location="bottom right"
        max-width="300"
        :close-on-content-click="false"
      >
        <template #activator="{ props }">
          <v-btn v-bind="props" icon aria-label="Log actions">
            <UiIcon name="mdi-dots-horizontal" size="1.25em" />
          </v-btn>
        </template>
        <v-list density="compact">
          <v-list-item
            v-if="row.topologyNodeId"
            :to="logToRoute(row)"
            prepend-icon="mdi-link-variant"
          />
          <LogDisseminations
            :log="row"
            :disseminations="systemDisseminations"
            :disseminationStatus="props.disseminationStatus"
            @disseminate-log="(log, dis) => emit('disseminateLog', log, dis)"
          />
        </v-list>
      </v-menu>
    </template>
  </UiTable>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { computed } from 'vue'
import { useTable, type ColumnDef } from '@tanstack/vue-table'
import { toHumanReadableDateTime } from '@/lib/date'
import {
  type LogMessage,
  logToIcon,
  logToColor,
  logToRoute,
  type LogActionEmit,
  type LogDisseminationStatus,
} from '@/lib/log'
import { LogDisplayDisseminationAction } from '@deltares/fews-pi-requests'
import LogDisseminations from '@/components/logdisplay/LogDisseminations.vue'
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
