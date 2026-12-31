<template>
  <UiTable
    :table="table"
    :aria-label="t('importExportStatus.tableLabel')"
    :marks-room="hasMarks"
  >
    <template #marks="{ headerHeight, list }">
      <UiScrollMarks
        v-model:shown="hasMarks"
        :aria-label="t('importExportStatus.marks.label')"
        :sections="sections"
        :list="list"
        :inset="headerHeight"
      />
    </template>
    <template #cell-statusType="{ row }">
      {{ t(`importExportStatus.typeOf.${row.statusType}`) }}
    </template>
    <template #cell-lastSuccessfulTime="{ row }">
      <UiChip :color="row.lastSuccessfulTimeBackgroundColor" variant="filled">{{
        row.lastSuccessfulTime
      }}</UiChip>
    </template>
    <template #cell-filesFailedCount="{ row }">
      <UiChip
        :color="row.filesFailedCount ? 'error' : 'neutral'"
        variant="filled"
        >{{ row.filesFailedCount }}</UiChip
      >
    </template>
    <template #footer>
      <UiSelect
        :aria-label="t('importExportStatus.rowsPerPage')"
        :items="
          [100, 200, 300].map((n) => ({ label: String(n), value: String(n) }))
        "
        :model-value="String(table.atoms.pagination.get().pageSize)"
        @update:model-value="table.setPageSize(Number($event))"
      />
      <UiIconButton
        :label="t('common.previousPage')"
        icon="mdi-chevron-left"
        :disabled="!table.getCanPreviousPage()"
        @click="table.previousPage()"
      />
      {{ table.atoms.pagination.get().pageIndex + 1 }} /
      {{ Math.max(1, table.getPageCount()) }}
      <UiIconButton
        :label="t('common.nextPage')"
        icon="mdi-chevron-right"
        :disabled="!table.getCanNextPage()"
        @click="table.nextPage()"
      />
    </template>
  </UiTable>
</template>
<script setup lang="ts">
import UiTable from '@/components/ui/table/UiTable.vue'
import UiSelect from '@/components/ui/select/UiSelect.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiChip from '@/components/ui/chip/UiChip.vue'
import { UiScrollMarks } from '@/components/ui/scroll-marks'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  useTable,
  createPaginatedRowModel,
  rowPaginationFeature,
  tableFeatures,
} from '@tanstack/vue-table'
import { sortableTableFeatures } from '@/components/ui/table/features'
import { useImportExportStatus } from './useImportExportStatus'
import type { ImportExportStatusItem } from './statusTypes'
import { useStatusSections } from './useStatusSections'
const props = defineProps<{ timeOut: number }>()
const { t } = useI18n()
const { statusItems, startPolling, stopPolling } = useImportExportStatus({
  pollIntervalMs: props.timeOut,
})
const features = tableFeatures({
  ...sortableTableFeatures,
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
})
const table = useTable<typeof features, ImportExportStatusItem>({
  features,
  data: statusItems,
  initialState: { pagination: { pageIndex: 0, pageSize: 100 } },
  columns: computed(() => [
    { header: t('importExportStatus.type'), accessorKey: 'statusType' },
    { header: t('importExportStatus.source'), accessorKey: 'dataFeed' },
    { header: t('importExportStatus.directory'), accessorKey: 'directory' },
    {
      header: t('importExportStatus.lastSuccessfulTime'),
      accessorKey: 'lastSuccessfulTime',
    },
    {
      header: t('importExportStatus.lastFile'),
      accessorKey: 'lastSuccessfulFile',
    },
    {
      header: t('importExportStatus.filesSuccessful'),
      accessorKey: 'filesSuccessfulCount',
    },
    {
      header: t('importExportStatus.failedFiles'),
      accessorKey: 'filesFailedCount',
    },
  ]),
})
// Of the page that is shown, in its order
const sections = useStatusSections(
  computed(() => table.getRowModel().rows.map(({ original }) => original)),
  () => table.atoms.sorting.get()[0]?.id,
)
const hasMarks = ref<boolean>()
onUnmounted(() => {
  stopPolling()
})

onMounted(async () => {
  await startPolling()
})
</script>
