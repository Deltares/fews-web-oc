<template>
  <div ref="container" class="tw:h-full tw:w-full tw:min-w-0">
    <UiSplitView
      v-model:size="size"
      unit="%"
      :default-size="50"
      :min-side="320"
      :label="t('timeSeries.resize')"
      :open="open"
      :expanded="maximized || narrow"
    >
      <slot />
      <template #side>
        <slot name="time-series" :window-actions="windowActions" />
      </template>
    </UiSplitView>
  </div>
</template>

<script setup lang="ts">
/**
 * A display (map, SSD, micro frontend) with the time series window next to
 * it. In a narrow space the window takes the place of the display until it
 * is closed. The split measures its own space, so the displays need no
 * breakpoints of their own.
 *
 * The share of the window is the same for all displays and stored in this
 * browser. Bind `window-actions` to `TimeSeriesWindowActions` in the toolbar
 * of the window.
 */
import UiSplitView from '@/components/ui/layout/UiSplitView.vue'
import { StorageSerializers, useElementSize, useStorage } from '@vueuse/core'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  /** Whether there is a time series window */
  open: boolean
}>()

const { t } = useI18n()

/** In px; no room for the display and the time series next to each other */
const NARROW = 840
const { width } = useElementSize(useTemplateRef('container'))
const narrow = computed(() => width.value > 0 && width.value <= NARROW)

const maximized = ref(false)
watch(
  () => props.open,
  (open) => {
    if (!open) maximized.value = false
  },
)

const windowActions = computed(() => ({
  // Alone in its space the window is as large as it gets
  canMaximize: !narrow.value,
  maximized: maximized.value,
  onToggleMaximize: () => {
    maximized.value = !maximized.value
  },
}))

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
