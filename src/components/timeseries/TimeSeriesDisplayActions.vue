<template>
  <!-- At most two, so they need no menu -->
  <PanelRowPart
    v-for="item in displayActionItems"
    :key="item.part"
    :part="item.part"
    :entries="[
      {
        id: item.part,
        name: item.label,
        icon: item.icon,
        disabled: item.disabled,
        action: item.action,
      },
    ]"
  >
    <UiIconButton
      size="bar"
      :icon="item.icon"
      :label="item.label"
      :disabled="item.disabled"
      @click="item.action"
    />
  </PanelRowPart>
  <TimeSeriesFileDownloadComponent
    v-model="showDownloadDialog"
    :config="displayConfig"
    :options="options"
    :filter="filter"
  />
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import PanelRowPart from '@/components/dashboard/PanelRowPart.vue'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type {
  FilterActionsFilter,
  TimeSeriesGridActionsFilter,
} from '@deltares/fews-pi-requests'
import TimeSeriesFileDownloadComponent from '@/components/download/TimeSeriesFileDownloadComponent.vue'
import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import type { ChartsSettings } from '@/lib/topology/componentSettings'
import type { DynamicReportPanelConfig } from '@/services/useDynamicReport'
import { useSelectedDate } from '@/services/useSelectedDate'
import { useUserSettingsStore } from '@/stores/userSettings'

interface Props {
  displayConfig?: DisplayConfig | null
  currentTime?: Date
  dynamicReport?: DynamicReportPanelConfig | null
  downloadReport?: boolean
  filter?: FilterActionsFilter | TimeSeriesGridActionsFilter
  settings: ChartsSettings
}

const props = withDefaults(defineProps<Props>(), { downloadReport: true })
const emit = defineEmits<{ 'export-report': [] }>()
const { t } = useI18n()
const { selectedDate } = useSelectedDate(() => props.currentTime)
const dynamicReportTime = computed(() => {
  const date = selectedDate.value
  if (
    props.dynamicReport?.capabilities.dimension?.name !== 'time' ||
    !date ||
    Number.isNaN(date.getTime())
  ) {
    return undefined
  }
  return date.toISOString()
})

const userSettings = useUserSettingsStore()
const options = computed<
  Pick<FilterActionsFilter, 'useDisplayUnits' | 'convertDatum'>
>(() => ({
  useDisplayUnits: userSettings.useDisplayUnits,
  convertDatum: userSettings.convertDatum,
}))

const showDownloadDialog = ref(false)

const displayActionItems = computed(() => {
  const dataDownloadEnabled = props.settings.actions.downloadData
  return [
    {
      part: 'download' as const,
      icon: 'mdi-download',
      label: t('download.downloadTimeSeries'),
      action: () => {
        showDownloadDialog.value = true
      },
      disabled: (props.displayConfig?.index ?? -1) === -1,
      hidden: !dataDownloadEnabled,
    },
    {
      part: 'export' as const,
      icon: 'mdi-file-export',
      label: t('dynamicReport.exportReport') + '...',
      action: () => emit('export-report'),
      disabled:
        props.dynamicReport?.capabilities.dimension?.name === 'time' &&
        dynamicReportTime.value === undefined,
      hidden:
        !props.downloadReport ||
        !props.settings.dynamicReportDisplay.enabled ||
        !props.dynamicReport,
    },
  ].filter((item) => !item.hidden)
})
</script>
