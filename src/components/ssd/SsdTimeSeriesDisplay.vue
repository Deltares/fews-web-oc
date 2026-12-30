<template>
  <WindowComponent>
    <template v-slot:toolbar>
      <UiSegmentedControl
        class="tw:shrink-0"
        size="bar"
        :label="t('charts.displayType.label')"
        :items="displayTypeItems"
        :model-value="displayType"
        @update:model-value="displayType = $event ?? displayType"
      />
      <UiDivider
        v-if="displayConfig?.title"
        vertical
        decorative
        :class="windowTitleDividerClasses"
      />
      <div :class="windowTitleClasses">
        <WindowTitle
          v-if="displayConfig?.title"
          class="tw:truncate tw:px-2"
          :title="displayConfig.title"
        >
          {{ displayConfig.title }}
        </WindowTitle>
      </div>
    </template>
    <template v-slot:toolbar-append>
      <slot name="toolbar-append" />
    </template>
    <TimeSeriesComponent :config="displayConfig" :displayType="displayType">
    </TimeSeriesComponent>
  </WindowComponent>
</template>

<script setup lang="ts">
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import {
  UiSegmentedControl,
  type UiSegmentedItem,
} from '@/components/ui/segmented'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { configManager } from '@/services/application-config'
import { useSsdPi, UseSsdPiOptions } from '@/services/useSsdPi/index.ts'
import {
  windowTitleClasses,
  windowTitleDividerClasses,
} from '@/components/general/windowTitle'
import WindowComponent from '@/components/general/WindowComponent.vue'
import WindowTitle from '@/components/general/WindowTitle.vue'
import TimeSeriesComponent from '@/components/timeseries/TimeSeriesComponent.vue'
import { DisplayType } from '@/lib/display/DisplayConfig'
import { useUserSettingsStore } from '@/stores/userSettings'

interface Props {
  panelId?: string
  objectId?: string
}

const props = withDefaults(defineProps<Props>(), {
  panelId: '',
  objectId: '',
})

const emit = defineEmits<{ (e: 'close', objectId: string): void }>()

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')

const settings = useUserSettingsStore()

const options = computed<UseSsdPiOptions>(() => {
  return {
    useDisplayUnits: settings.useDisplayUnits,
    convertDatum: settings.convertDatum,
  }
})

const { t } = useI18n()
const displayType = ref(DisplayType.TimeSeriesChart)
const displayTypeItems = computed<UiSegmentedItem<DisplayType>[]>(() => [
  {
    icon: 'mdi-chart-line',
    label: t('charts.displayType.chart'),
    value: DisplayType.TimeSeriesChart,
  },
  {
    icon: 'mdi-table',
    label: t('charts.displayType.table'),
    value: DisplayType.TimeSeriesTable,
  },
])

const { displayConfig } = useSsdPi(
  baseUrl,
  () => props.panelId,
  () => props.objectId,
  options,
)

watch(
  () => displayConfig,
  () => {
    if (!displayConfig.value) return

    if (displayConfig.value.subplots.length < 1) {
      onClose()
    }
  },
  { deep: true },
)

function onClose(): void {
  emit('close', props.objectId)
}
</script>
