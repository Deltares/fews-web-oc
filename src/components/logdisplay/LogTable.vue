<template>
  <v-data-table-virtual
    density="compact"
    :headers="headers"
    :items="logs"
    class="virtual-table"
    item-height="41"
  >
    <template #header.actions>
      <!-- empty  -->
    </template>
    <template #item.level="{ item }">
      <UiIcon
        :name="logToIcon(item)"
        size="1.5em"
        class="ms-2"
        :color="logToColor(item)"
      />
    </template>
    <template #item.actions="{ item }">
      <v-menu
        location="bottom right"
        max-width="300"
        :close-on-content-click="false"
      >
        <template #activator="{ props }">
          <v-btn v-bind="props" icon>
            <UiIcon name="mdi-dots-horizontal" size="1.25em" />
          </v-btn>
        </template>
        <v-list density="compact">
          <v-list-item
            v-if="item.topologyNodeId"
            :to="logToRoute(item)"
            prepend-icon="mdi-link-variant"
          />
          <LogDisseminations
            :log="item"
            :disseminations="systemDisseminations"
            :disseminationStatus="props.disseminationStatus"
            @disseminate-log="(log, dis) => emit('disseminateLog', log, dis)"
          />
        </v-list>
      </v-menu>
    </template>
  </v-data-table-virtual>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { toHumanReadableDateTime } from '@/lib/date'
import {
  type LogMessage,
  logToIcon,
  logToColor,
  logToRoute,
  LogActionEmit,
  type LogDisseminationStatus,
} from '@/lib/log'
import { LogDisplayDisseminationAction } from '@deltares/fews-pi-requests'
import { computed } from 'vue'
import LogDisseminations from '@/components/logdisplay/LogDisseminations.vue'
import type { TaskRun } from '@/lib/taskruns'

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

const headers = computed(() => {
  const hasDisseminations = systemDisseminations.value.length
  const hasTopologyNodeId = props.logs.some((l) => l.topologyNodeId)
  const actionsHeader =
    hasDisseminations || hasTopologyNodeId
      ? [{ key: 'actions', sortable: false }]
      : []
  return [
    { title: 'Level', key: 'level' },
    {
      title: 'Time',
      width: '160px',
      key: 'entryTime',
      value: (item: LogMessage) => toHumanReadableDateTime(item.entryTime),
    },
    { title: 'Message', key: 'text' },
    ...actionsHeader,
  ]
})

const emit = defineEmits<LogActionEmit>()
</script>

<style scoped>
.virtual-table {
  background-color: transparent;
}

/* Hide last border-bottom of the table */
.virtual-table
  :deep(.v-table__wrapper > table > tbody > tr:nth-last-child(2) > td) {
  border-bottom: none !important;
}
</style>
