<template>
  <div class="status-panel tw:h-full tw:flex tw:flex-col">
    <div
      class="tw:flex tw:shrink-0 tw:flex-wrap tw:items-center tw:gap-2 tw:p-2"
    >
      <UiSegmentedControl
        v-if="isCombinedMode"
        v-model="selectedSource"
        :label="t('importExportStatus.source')"
        :items="sourceFilterOptions"
      />
      <UiButton
        class="tw:ms-auto"
        :variant="failedOnly ? 'tonal' : 'text'"
        :active="failedOnly"
        :aria-pressed="failedOnly"
        :prepend-icon="
          failedOnly ? 'mdi-alert-circle' : 'mdi-alert-circle-outline'
        "
        @click="failedOnly = !failedOnly"
      >
        {{ t('importExportStatus.failedOnly') }}
        <span :class="segmentedCountClasses">{{ failedCount }}</span>
      </UiButton>
    </div>
    <UiVirtualList
      v-if="filteredStatusItems.length"
      class="tw:overflow-y-auto tw:grow"
      :items="filteredStatusItems"
      :item-height="42"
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
      {{ emptyMessage }}
    </p>
  </div>
</template>

<script setup lang="ts">
import UiVirtualList from '@/components/ui/virtual/UiVirtualList.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import { segmentedCountClasses } from '@/components/ui/segmented/classes'
import { useI18n } from 'vue-i18n'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  UiSegmentedControl,
  type UiSegmentedItem,
} from '@/components/ui/segmented'
import type { ImportExportStatusItem, StatusSource } from './statusTypes'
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

const { t } = useI18n()

const { statusItems, loaded, startPolling, stopPolling } =
  useImportExportStatus({
    pollIntervalMs: 10000,
  })
const expandedItems = ref<Record<string, boolean>>({})
const selectedSource = ref<StatusSource | 'all'>('all')
const failedOnly = ref(false)

const isCombinedMode = computed(() => props.statusType === 'all')

// The source of a single-source view is fixed
const source = computed(() =>
  isCombinedMode.value ? selectedSource.value : props.statusType,
)

function hasFailed(item: ImportExportStatusItem): boolean {
  return item.filesFailedCount > 0
}

function ofSource(
  items: ImportExportStatusItem[],
  source: StatusSource | 'all',
): ImportExportStatusItem[] {
  return source === 'all'
    ? items
    : items.filter((item) => item.statusType === source)
}

const resultItems = computed(() =>
  failedOnly.value ? statusItems.value.filter(hasFailed) : statusItems.value,
)

const sourceFilterOptions = computed(() =>
  (['all', 'import', 'export'] as const).map(
    (value): UiSegmentedItem<StatusSource | 'all'> => ({
      value,
      label: t(value === 'all' ? 'common.all' : `importExportStatus.${value}`),
      count: ofSource(resultItems.value, value).length,
    }),
  ),
)

const failedCount = computed(
  () => ofSource(statusItems.value, source.value).filter(hasFailed).length,
)

const filteredStatusItems = computed(() =>
  ofSource(resultItems.value, source.value),
)

const emptyMessage = computed(() =>
  t(
    `importExportStatus.${failedOnly.value ? 'noneFailed' : 'none'}.${source.value}`,
  ),
)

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
