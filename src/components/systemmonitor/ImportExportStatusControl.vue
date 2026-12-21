<template>
  <div class="status-panel tw:h-full tw:flex tw:flex-col">
    <div
      class="tw:flex tw:flex-wrap tw:gap-x-4 tw:gap-y-2 tw:px-2 tw:pt-3 tw:pb-2 tw:items-center tw:shrink-0"
    >
      <UiSegmentedControl
        v-if="isCombinedMode"
        v-model="selectedSource"
        label="Source"
        :items="sourceFilterOptions"
      />
      <UiSegmentedControl
        v-model="selectedResult"
        label="Status"
        :items="resultFilterOptions"
      />
    </div>
    <UiVirtualList
      v-if="filteredStatusItems.length"
      class="tw:overflow-y-auto tw:grow"
      :items="filteredStatusItems"
      :item-height="62"
    >
      <template #default="{ item }">
        <div class="tw:my-1 tw:mx-2">
          <ImportExportStatusSummary
            :item="item"
            v-model:expanded="expandedItems[item.dataFeed]"
            @open-side-panel="emit('openSidePanel', $event)"
          />
        </div>
      </template>
    </UiVirtualList>
    <p
      v-else-if="loaded"
      class="tw:m-0 tw:px-4 tw:py-6 tw:text-center tw:text-(--ui-muted)"
    >
      No {{ emptyDescription }}
    </p>
  </div>
</template>

<script setup lang="ts">
import UiVirtualList from '@/components/ui/virtual/UiVirtualList.vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  UiSegmentedControl,
  type UiSegmentedItem,
} from '@/components/ui/segmented'
import type {
  ImportExportStatusItem,
  StatusResultFilter,
  StatusSource,
} from './statusTypes'
import ImportExportStatusSummary from './ImportExportStatusSummary.vue'
import type { SidePanelRequest } from '@/lib/sidepanel'
import { useImportExportStatus } from './useImportExportStatus'

interface Props {
  statusType?: 'import' | 'export' | 'all'
}

const props = withDefaults(defineProps<Props>(), {
  statusType: 'all',
})

interface Emits {
  openSidePanel: [request: SidePanelRequest]
}
const emit = defineEmits<Emits>()

const { statusItems, loaded, startPolling, stopPolling } =
  useImportExportStatus({
    pollIntervalMs: 10000,
  })
const expandedItems = ref<Record<string, boolean>>({})
const selectedSource = ref<StatusSource | 'all'>('all')
const selectedResult = ref<StatusResultFilter | 'all'>('all')

const isCombinedMode = computed(() => props.statusType === 'all')

function resultOf(item: ImportExportStatusItem): StatusResultFilter {
  return item.filesFailedCount > 0 ? 'unsuccessful' : 'successful'
}

function sourceMatches(item: ImportExportStatusItem): boolean {
  const source = isCombinedMode.value ? selectedSource.value : props.statusType
  return source === 'all' || item.statusType === source
}

function resultMatches(item: ImportExportStatusItem): boolean {
  return (
    selectedResult.value === 'all' || resultOf(item) === selectedResult.value
  )
}

const sourceFilterOptions = computed<UiSegmentedItem<StatusSource | 'all'>[]>(
  () => {
    const items = statusItems.value.filter(resultMatches)
    const count = (source: StatusSource) =>
      items.filter((item) => item.statusType === source).length
    return [
      { value: 'all', label: 'All', count: items.length },
      { value: 'import', label: 'Import', count: count('import') },
      { value: 'export', label: 'Export', count: count('export') },
    ]
  },
)

const resultFilterOptions = computed<
  UiSegmentedItem<StatusResultFilter | 'all'>[]
>(() => {
  const items = statusItems.value.filter(sourceMatches)
  const count = (result: StatusResultFilter) =>
    items.filter((item) => resultOf(item) === result).length
  return [
    { value: 'all', label: 'All', count: items.length },
    { value: 'successful', label: 'Successful', count: count('successful') },
    {
      value: 'unsuccessful',
      label: 'Unsuccessful',
      count: count('unsuccessful'),
    },
  ]
})

const filteredStatusItems = computed<ImportExportStatusItem[]>(() =>
  statusItems.value.filter(
    (item) => sourceMatches(item) && resultMatches(item),
  ),
)

const emptyDescription = computed(() => {
  const result =
    selectedResult.value === 'all' ? '' : `${selectedResult.value} `
  const source = isCombinedMode.value ? selectedSource.value : props.statusType
  const kind = source === 'all' ? 'imports or exports' : `${source}s`
  return `${result}${kind}`
})

onUnmounted(() => {
  stopPolling()
})

onMounted(async () => {
  await startPolling()
})
</script>

<style scoped>
.status-panel {
  min-height: 0;
}
</style>
