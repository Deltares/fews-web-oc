<template>
  <div ref="container" class="tw:h-full tw:w-full tw:min-w-0">
    <UiSplitView
      v-model:size="size"
      unit="%"
      :default-size="50"
      :min-side="320"
      :label="t('timeSeries.resize')"
      :open="open && !showsDisplay"
      :expanded="maximized || narrow"
    >
      <div class="tw:flex tw:h-full tw:flex-col">
        <UiToolbar v-if="showsDisplay" class="weboc-pane-header tw:shrink-0">
          <template #append>
            <UiButton
              size="bar"
              data-time-series-switch="window"
              prepend-icon="mdi-chart-line"
              @click="switchTo('window')"
              >{{ t('timeSeries.title') }}</UiButton
            >
            <slot name="display-actions" />
          </template>
        </UiToolbar>
        <div class="tw:min-h-0 tw:flex-1"><slot :covered="covered" /></div>
      </div>
      <template #side>
        <slot
          name="time-series"
          :window-actions="windowActions"
          :shown="!showsDisplay"
          :covers="covered"
        />
      </template>
    </UiSplitView>
  </div>
</template>

<script setup lang="ts">
/**
 * A display (map, SSD, micro frontend) with the time series window next to
 * it. In a narrow space the window takes the place of the display; a button in
 * each of them shows the other. The split measures its own space, so the displays need no
 * breakpoints of their own.
 *
 * The share of the window is the same for all displays and stored in this
 * browser. Bind `window-actions` to `TimeSeriesWindowActions` in the toolbar
 * of the window.
 *
 * While the display has taken the place of the window, the window stays
 * mounted but cannot be reached: `shown` is false then. Buttons that have to
 * be there at all times go in `display-actions` as well, at the end of the
 * toolbar of the display.
 *
 * The other way round, the window can take the place of the display, in a
 * narrow space or when it is maximized: `covered` (default slot) and `covers`
 * (window) are true then. The display stays mounted but cannot be reached,
 * so buttons of its own that have to be there at all times go in the toolbar
 * of the window then.
 */
import UiButton from '@/components/ui/button/UiButton.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import UiSplitView from '@/components/ui/layout/UiSplitView.vue'
import { StorageSerializers, useElementSize, useStorage } from '@vueuse/core'
import { computed, nextTick, provide, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { isWindowHiddenKey } from '@/services/usePeriodUse'
import { TIME_SERIES_SPLIT_WIDTH } from './splitWidth'

const props = defineProps<{
  /** Whether there is a time series window */
  open: boolean
  /** What the time series are of; another selection shows the window again */
  selection?: string
  /** Whether the display is a map, for the name of the button that shows it */
  isMap?: boolean
}>()

const { t } = useI18n()

/** In px; on a phone a text would push the other buttons to a next row */
const ICON_ONLY_WIDTH = 480

const container = useTemplateRef('container')
const { width } = useElementSize(container)
// Rounded: a split can leave a fraction less than the width it was asked for
const narrow = computed(
  () => width.value > 0 && Math.round(width.value) < TIME_SERIES_SPLIT_WIDTH,
)

/** What the user wants to see when there is only room for one */
const preferred = ref<'window' | 'display'>('window')
const showsDisplay = computed(
  () => props.open && narrow.value && preferred.value === 'display',
)
// The charts in the window stay mounted, but do not count for the header
provide(isWindowHiddenKey, showsDisplay)
const maximized = ref(false)
/** The window has taken the place of the display */
const covered = computed(
  () => props.open && !showsDisplay.value && (narrow.value || maximized.value),
)
watch([() => props.open, () => props.selection], () => {
  preferred.value = 'window'
})

async function switchTo(target: 'window' | 'display') {
  preferred.value = target
  // The button that was used is gone; go on with the one that goes back
  await nextTick()
  const back = target === 'display' ? 'window' : 'display'
  container.value
    ?.querySelector<HTMLElement>(`[data-time-series-switch="${back}"]`)
    ?.focus()
}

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
  display: narrow.value
    ? {
        label: props.isMap ? t('timeSeries.map') : t('timeSeries.display'),
        icon: props.isMap ? 'mdi-map-outline' : 'mdi-image-outline',
        iconOnly: width.value < ICON_ONLY_WIDTH,
      }
    : undefined,
  onShowDisplay: () => switchTo('display'),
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
