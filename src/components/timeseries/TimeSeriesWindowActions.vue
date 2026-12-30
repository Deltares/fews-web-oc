<template>
  <PanelRowPart
    v-if="display"
    part="view"
    :entries="[
      {
        id: 'display',
        name: display.label,
        icon: display.icon,
        action: () => emit('showDisplay'),
      },
    ]"
  >
    <UiIconButton
      v-if="display.iconOnly"
      size="bar"
      data-time-series-switch="display"
      :icon="display.icon"
      :label="display.label"
      @click="emit('showDisplay')"
    />
    <UiButton
      v-else
      size="bar"
      class="tw:shrink-0"
      data-time-series-switch="display"
      :prepend-icon="display.icon"
      @click="emit('showDisplay')"
      >{{ display.label }}</UiButton
    >
  </PanelRowPart>
  <PanelRowPart
    v-if="canMaximize"
    part="view"
    :entries="[
      {
        id: 'maximize',
        name: maximized ? t('timeSeries.restore') : t('timeSeries.maximize'),
        icon: maximized ? 'mdi-fullscreen-exit' : 'mdi-fullscreen',
        action: () => emit('toggleMaximize'),
      },
    ]"
  >
    <UiIconButton
      size="bar"
      :label="maximized ? t('timeSeries.restore') : t('timeSeries.maximize')"
      :icon="maximized ? 'mdi-fullscreen-exit' : 'mdi-fullscreen'"
      @click="emit('toggleMaximize')"
    />
  </PanelRowPart>
  <UiIconButton
    size="bar"
    icon="mdi-close"
    :label="t('timeSeries.close')"
    @click="emit('close')"
  />
</template>

<script setup lang="ts">
/** The buttons at the end of the toolbar of a window in `TimeSeriesSplit` */
import PanelRowPart from '@/components/dashboard/PanelRowPart.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { useI18n } from 'vue-i18n'

defineProps<{
  canMaximize: boolean
  maximized: boolean
  /** The display that the window replaces, for the button that shows it */
  display?: { label: string; icon: string; iconOnly: boolean }
}>()
const emit = defineEmits<{
  toggleMaximize: []
  showDisplay: []
  close: []
}>()

const { t } = useI18n()
</script>
