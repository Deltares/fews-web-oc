<template>
  <UiSplitView
    v-model:size="size"
    unit="%"
    :default-size="50"
    :min-side="320"
    :label="t('timeSeries.resize')"
    :open="open"
    :expanded="expanded"
  >
    <slot />
    <template #side><slot name="time-series" /></template>
  </UiSplitView>
</template>

<script setup lang="ts">
/**
 * A display (map, SSD, micro frontend) with the time series window next to
 * it. The share of the window is the same for all displays and stored in
 * this browser.
 */
import UiSplitView from '@/components/ui/layout/UiSplitView.vue'
import { StorageSerializers, useStorage } from '@vueuse/core'
import { useI18n } from 'vue-i18n'

defineProps<{
  /** Whether there is a time series window */
  open: boolean
  /** The window takes all the room, maximized or on a small screen */
  expanded?: boolean
}>()

const { t } = useI18n()

// Not kept in sync between displays that are open at the same time: resizing
// one on a dashboard must not move the others
const size = useStorage<number | null>(
  'weboc-time-series-size-v1.0.0',
  null,
  globalThis.localStorage,
  {
    serializer: StorageSerializers.number,
    writeDefaults: false,
    listenToStorageChanges: false,
  },
)
</script>
