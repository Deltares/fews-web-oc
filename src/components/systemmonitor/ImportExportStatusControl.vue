<template>
  <div class="status-panel tw:h-full tw:flex tw:flex-col">
    <div class="tw:flex tw:pt-3 tw:pb-2 tw:items-center tw:shrink-0">
      <BaseTaskFilterControl
        v-if="isCombinedMode"
        v-model="selectedSources"
        :items="sourceFilterOptions"
        label="Source"
      />
      <BaseTaskFilterControl
        v-model="selectedResults"
        :items="resultFilterOptions"
        label="Status"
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
  </div>
</template>

<script setup lang="ts">
import UiVirtualList from '@/components/ui/virtual/UiVirtualList.vue'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import BaseTaskFilterControl from '@/components/tasks/BaseTaskFilterControl.vue'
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

const { statusItems, startPolling, stopPolling } = useImportExportStatus({
  pollIntervalMs: 10000,
})
const expandedItems = ref<Record<string, boolean>>({})
const selectedSources = ref<StatusSource[]>(['import', 'export'])
const selectedResults = ref<StatusResultFilter[]>([
  'successful',
  'unsuccessful',
])

const isCombinedMode = computed(() => props.statusType === 'all')

watch(
  () => props.statusType,
  (statusType) => {
    if (statusType === 'import') {
      selectedSources.value = ['import']
    } else if (statusType === 'export') {
      selectedSources.value = ['export']
    } else {
      selectedSources.value = ['import', 'export']
    }
  },
  { immediate: true },
)

const sourceFilterOptions: Array<{
  id: string
  title: string
  value: StatusSource
}> = [
  { id: 'import', title: 'Import', value: 'import' },
  { id: 'export', title: 'Export', value: 'export' },
]

const resultFilterOptions: Array<{
  id: string
  title: string
  value: StatusResultFilter
}> = [
  { id: 'successful', title: 'Successful', value: 'successful' },
  { id: 'unsuccessful', title: 'Unsuccessful', value: 'unsuccessful' },
]

const filteredStatusItems = computed<ImportExportStatusItem[]>(() => {
  return statusItems.value.filter((item) => {
    const sourceMatches = isCombinedMode.value
      ? selectedSources.value.includes(item.statusType)
      : item.statusType === props.statusType

    const resultType: StatusResultFilter =
      item.filesFailedCount > 0 ? 'unsuccessful' : 'successful'
    const resultMatches = selectedResults.value.includes(resultType)
    return sourceMatches && resultMatches
  })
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
