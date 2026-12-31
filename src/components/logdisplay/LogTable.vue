<template>
  <UiTable
    :table="table"
    virtualized
    :aria-label="t('logDisplay.messages')"
    :marks-room="hasMarks"
  >
    <template #marks="{ headerHeight, list }">
      <UiScrollMarks
        v-model:shown="hasMarks"
        :aria-label="t('logDisplay.marksOfRun')"
        :sections="sections"
        :list="list"
        :inset="headerHeight"
      />
    </template>
    <template #cell-level="{ row }">
      <UiIcon
        :name="logToIcon(row)"
        size="1.5em"
        class="tw:ms-2"
        :color="logToColor(row)"
        :label="levelToTitle(logToLevel(row), t)"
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
import { UiScrollMarks } from '@/components/ui/scroll-marks'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTable, type ColumnDef } from '@tanstack/vue-table'
import { toHumanReadableDateTime } from '@/lib/date'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import {
  type LogMessage,
  levelToTitle,
  logToIcon,
  logToLevel,
  logToColor,
  type LogActionEmit,
  type LogDisseminationStatus,
} from '@/lib/log'
import { LogDisplayDisseminationAction } from '@deltares/fews-pi-requests'
import LogActionsMenu from '@/components/logdisplay/LogActionsMenu.vue'
import { useDaySections } from '@/components/logdisplay/useDaySections'
import type { VirtualScrollItem } from '@/services/useLogDisplayLogs'
import type { TaskRun } from '@/lib/taskruns'
import UiTable from '@/components/ui/table/UiTable.vue'
import { sortableTableFeatures } from '@/components/ui/table/features'

interface Props {
  /** Of one task run on one day, as the log display groups them */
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
      { accessorKey: 'level', header: t('logDisplay.column.level') },
      {
        id: 'entryTime',
        accessorFn: (item) => item.entryTime,
        header: t('logDisplay.column.time'),
        sortFn: 'datetime',
      },
      { accessorKey: 'text', header: t('logDisplay.column.message') },
      ...actionsColumn,
    ]
  },
)

const table = useTable<typeof sortableTableFeatures, LogMessage>({
  features: sortableTableFeatures,
  columns,
  data: computed(() => props.logs),
})

// In the order of the table, whichever column it is sorted by: all messages
// are of one day. The day itself is not a row here.
const markedRows = computed<VirtualScrollItem[]>(() => {
  const rows = table.getRowModel().rows
  if (rows.length === 0) return []
  const day = toDisplayDateTime(new Date(rows[0].original.entryTime))
  return [
    { type: 'dateSeparator', date: day.toISODate() ?? '' },
    ...rows.map(({ original }) => ({
      type: 'logItem' as const,
      logs: [original],
    })),
  ]
})
const sections = useDaySections(markedRows, 1)
const hasMarks = ref<boolean>()

const emit = defineEmits<LogActionEmit>()
</script>
