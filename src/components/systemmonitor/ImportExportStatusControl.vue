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
    <StatusUnavailable class="tw:mx-2 tw:mb-1" :messages="unavailable" />
    <UiVirtualList
      v-if="filteredStatusItems.length"
      class="tw:overflow-y-auto tw:grow"
      :items="filteredStatusItems"
      :item-key="statusItemKey"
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
      v-else-if="loaded && !failing"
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
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  UiSegmentedControl,
  type UiSegmentedItem,
} from '@/components/ui/segmented'
import type { ImportExportStatusItem, StatusSource } from './statusTypes'
import ImportExportStatusSummary from './ImportExportStatusSummary.vue'
import type { SidePanelRequest } from '@/lib/sidepanel'
import { useImportExportStatus } from './useImportExportStatus'
import {
  statusItemKey,
  useImportExportStatusStore,
} from '@/stores/importExportStatus'
import StatusUnavailable from '@/components/sidepanel/StatusUnavailable.vue'
import { useUnavailableText } from '@/services/useSidePanelStatus/unavailableText'
import { unavailableSince } from '@/services/useSharedPolling/requestFailure'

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

// The sources of this view; the view of one source does not request the other
const sources: StatusSource[] =
  props.statusType === 'all' ? ['import', 'export'] : [props.statusType]
const { statusItems, loaded, startPolling, stopPolling } =
  useImportExportStatus({
    pollIntervalMs: 10000,
    sources,
  })
const store = useImportExportStatusStore()
const unavailableText = useUnavailableText()
const unavailable = computed(() =>
  sources.flatMap((source) =>
    unavailableText(source, unavailableSince(store.failures[source])),
  ),
)
// An empty list says nothing while a request fails
const failing = computed(() => sources.some((source) => store.failures[source]))
// Seeing the panel is seeing the failures
watch(
  () => store.failedKeys(sources),
  (keys) => store.markSeen(keys),
  { immediate: true },
)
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

// Items keep their place between requests, whatever order the server uses
const places = new Map<string, number>()
function placeOf(item: ImportExportStatusItem): number {
  const key = statusItemKey(item)
  if (!places.has(key)) places.set(key, places.size)
  return places.get(key)!
}

const sortedItems = computed(() => {
  statusItems.value.forEach(placeOf)
  return statusItems.value.toSorted(
    (a, b) =>
      Number(hasFailed(b)) - Number(hasFailed(a)) || placeOf(a) - placeOf(b),
  )
})

const resultItems = computed(() =>
  failedOnly.value ? sortedItems.value.filter(hasFailed) : sortedItems.value,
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
