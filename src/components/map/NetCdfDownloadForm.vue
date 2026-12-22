<template>
  <DrawBoundingBoxControl
    v-if="dialogOpen && downloadType === 'pointCloud'"
    v-model="bbox"
  />
  <UiDialog
    v-model:open="showDialog"
    :title="t('download.downloadData')"
    :max-width="400"
  >
    <div class="tw:flex tw:flex-col tw:gap-3">
      <UiSelect
        v-model="downloadTypeValue"
        :items="downloadOptions"
        :label="t('download.dataType')"
      />

      <UiSelect
        v-model="fileFormatValue"
        :items="fileFormatOptions"
        :label="t('download.fileFormat')"
      />

      <div
        v-if="downloadType === 'pointCloud'"
        class="tw:flex tw:flex-col tw:gap-3"
      >
        <div class="tw:flex tw:items-center tw:gap-2">
          <span class="tw:flex-1 tw:text-(--ui-muted)">
            {{
              bbox ? t('download.boundingBox') : t('download.selectBoundingBox')
            }}
          </span>
          <UiTooltip :text="t('download.selectBoundingBox')" side="top">
            <template #activator="{ props: tooltipProps }">
              <UiIconButton
                :tooltip="false"
                v-bind="tooltipProps"
                icon="mdi-selection-drag"
                variant="tonal"
                :label="t('download.drawBoundingBox')"
                :active="isDrawingBbox"
                :aria-pressed="isDrawingBbox"
                @click="toggleDrawingMode"
              />
            </template>
          </UiTooltip>
        </div>
        <div v-if="bbox" class="tw:grid tw:grid-cols-2 tw:gap-3">
          <UiTextField
            v-for="field in bboxFields"
            :key="field.key"
            type="number"
            :label="field.label"
            :model-value="String(Math.round(bbox[field.key] * 10000) / 10000)"
            @update:model-value="updateBbox(field.key, $event)"
          >
            <template #suffix>
              <span class="tw:text-(--ui-muted)">{{ field.suffix }}</span>
            </template>
          </UiTextField>
        </div>
      </div>

      <UiTextField
        v-model="startTimeInput"
        :label="t('download.startTime')"
        type="datetime-local"
      />

      <UiTextField
        v-model="endTimeInput"
        :label="t('download.endTime')"
        type="datetime-local"
      />

      <div class="tw:flex">
        <CopyUrlLink :url="url" :disabled="!canDownload" />
      </div>
      <div class="tw:flex">
        <DownloadDisclaimerAcceptance />
      </div>
    </div>
    <template #actions>
      <UiButton @click="dialogOpen = false">
        {{ t('common.cancel') }}
      </UiButton>
      <UiButton
        variant="filled"
        :loading="isDownloading"
        :disabled="!canDownload"
        @click="download"
      >
        {{ t('download.download') }}
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { configManager } from '@/services/application-config'
import { downloadFileAttachment } from '@/lib/download/downloadFiles'
import {
  fromDisplayDateTimeInputValue,
  getDisplayTimeZone,
  SYSTEM_TIME_ZONE,
  toDisplayDateTimeInputValue,
} from '@/lib/date/timeZone'
import CopyUrlLink from '@/components/share/CopyUrlLink.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { UiDialog } from '@/components/ui/dialog'
import UiTextField from '@/components/ui/field/UiTextField.vue'
import {
  UiSelect,
  type UiSelectItem,
  type UiSelectValue,
} from '@/components/ui/select'
import { UiTooltip } from '@/components/ui/tooltip'
import DrawBoundingBoxControl from './DrawBoundingBoxControl.vue'
import type { BoundingBox } from '@/services/useBoundingBox'
import {
  PiWebserviceProvider,
  TimeSeriesGridFilter,
} from '@deltares/fews-pi-requests'
import { useDownloadDisclaimerStore } from '@/stores/downloadDisclaimer'
import { useAlertsStore } from '@/stores/alerts'
import DownloadDisclaimerAcceptance from '@/components/download/DownloadDisclaimerAcceptance.vue'
import { getRequestHeaders } from '@/lib/requests/transformRequest.ts'

interface Props {
  layerName: string
  defaultStartTime?: string | null
  defaultEndTime?: string | null
}

const props = defineProps<Props>()
const dialogOpen = defineModel<boolean>({ default: false })
const { t } = useI18n()
const bbox = ref<BoundingBox | null>(null)
const downloadType = ref<DownloadType>('fullGrid')
const fileFormat = ref<NetCdfFormat>('netcdf4')
const startTimeInput = ref('')
const endTimeInput = ref('')
const isDownloading = ref(false)
const downloadDisclaimerStore = useDownloadDisclaimerStore()
const alertStore = useAlertsStore()

type DownloadType = 'fullGrid' | 'pointCloud'

const downloadOptions = computed<UiSelectItem[]>(() => [
  { label: t('download.fullGrid'), value: 'fullGrid' },
  { label: t('download.pointCloud'), value: 'pointCloud' },
])

const fileFormatOptions: UiSelectItem[] = [
  { label: 'netcdf4', value: 'netcdf4' },
  { label: 'netcdf3', value: 'netcdf3' },
]

// The selects allow no empty value: keep the current one instead
const downloadTypeValue = computed({
  get: () => downloadType.value,
  set: (value: UiSelectValue) => {
    if (typeof value === 'string') downloadType.value = value as DownloadType
  },
})

const fileFormatValue = computed({
  get: () => fileFormat.value,
  set: (value: UiSelectValue) => {
    if (typeof value === 'string') fileFormat.value = value as NetCdfFormat
  },
})

type BoundingBoxKey = 'lonMin' | 'lonMax' | 'latMin' | 'latMax'

const bboxFields: { key: BoundingBoxKey; label: string; suffix: string }[] = [
  { key: 'lonMin', label: 'Longitude', suffix: '°E' },
  { key: 'lonMax', label: 'Longitude', suffix: '°E' },
  { key: 'latMin', label: 'Latitude', suffix: '°N' },
  { key: 'latMax', label: 'Latitude', suffix: '°N' },
]

function updateBbox(key: BoundingBoxKey, value: string): void {
  if (!bbox.value) return
  bbox.value = { ...bbox.value, [key]: +value }
}

const isDrawingBbox = ref(false)

const showDialog = computed({
  get() {
    // Hide dialog when actively drawing
    if (isDrawingBbox.value && !bbox.value) {
      return false
    }
    return dialogOpen.value
  },
  set(value: boolean) {
    dialogOpen.value = value
    if (!value) {
      isDrawingBbox.value = false
    }
  },
})

// Reset bbox and drawing state when switching away from point cloud
watch(downloadType, (newType) => {
  if (newType !== 'pointCloud') {
    bbox.value = null
    isDrawingBbox.value = false
  }
})

watch(bbox, (newBbox) => {
  if (newBbox) {
    isDrawingBbox.value = false
  }
})

watch(
  () => [props.defaultStartTime, props.defaultEndTime],
  () => {
    if (props.defaultStartTime && props.defaultStartTime !== null) {
      const date = new Date(props.defaultStartTime)
      if (!Number.isNaN(date.getTime())) {
        startTimeInput.value = toDisplayDateTimeInputValue(date)
      }
    }
    if (props.defaultEndTime && props.defaultEndTime !== null) {
      const date = new Date(props.defaultEndTime)
      if (!Number.isNaN(date.getTime())) {
        endTimeInput.value = toDisplayDateTimeInputValue(date)
      }
    }
  },
  { immediate: true },
)

// Keep the entered times on a change of the display time zone
watch(getDisplayTimeZone, (_, oldTimeZone) => {
  startTimeInput.value = convertInputValue(startTimeInput.value, oldTimeZone)
  endTimeInput.value = convertInputValue(endTimeInput.value, oldTimeZone)
})

function convertInputValue(
  value: string,
  oldTimeZone: string | undefined,
): string {
  const date = fromDisplayDateTimeInputValue(
    value,
    oldTimeZone ?? SYSTEM_TIME_ZONE,
  )
  if (Number.isNaN(date.getTime())) return value
  return toDisplayDateTimeInputValue(date)
}

const canDownload = computed(() => {
  const startTime = fromDisplayDateTimeInputValue(startTimeInput.value)
  const endTime = fromDisplayDateTimeInputValue(endTimeInput.value)
  const basicRequirements =
    !!props.layerName &&
    !Number.isNaN(startTime.getTime()) &&
    !Number.isNaN(endTime.getTime()) &&
    !isDownloading.value &&
    (!downloadDisclaimerStore.isConfigured ||
      downloadDisclaimerStore.hasAccepted)

  // For point cloud, also require a bounding box
  if (downloadType.value === 'pointCloud') {
    return basicRequirements && !!bbox.value
  }

  return basicRequirements
})

watch(
  dialogOpen,
  (newValue) => {
    if (!newValue) return
    downloadDisclaimerStore.ensureShown()
  },
  { immediate: true },
)

function toggleDrawingMode() {
  if (bbox.value && !isDrawingBbox.value) {
    bbox.value = null
  }
  isDrawingBbox.value = !isDrawingBbox.value
}

type NetCdfFormat = 'netcdf3' | 'netcdf4'

interface NetCdfFilter extends Omit<TimeSeriesGridFilter, 'documentFormat'> {
  documentFormat: 'PI_NETCDF'
  netcdfFormat?: NetCdfFormat
  pointCloud?: boolean
  crs?: 'EPSG:3857' | 'EPSG:4326'
}

const url = computed(() => {
  const startDate = fromDisplayDateTimeInputValue(startTimeInput.value)
  const endDate = fromDisplayDateTimeInputValue(endTimeInput.value)
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return ''
  }

  const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
  const piProvider = new PiWebserviceProvider(baseUrl)

  const startTime = startDate.toISOString()
  const endTime = endDate.toISOString()

  // Build the filter for the grid timeseries request
  const filter: NetCdfFilter = {
    documentFormat: 'PI_NETCDF',
    layers: props.layerName,
    importFromExternalDataSource: false,
    useDisplayUnits: false,
    netcdfFormat: fileFormat.value === 'netcdf3' ? fileFormat.value : undefined,
    startTime,
    endTime,
  }

  if (downloadType.value === 'pointCloud') {
    filter.pointCloud = true
    filter.crs = 'EPSG:4326' // https://epsg.io/?q=4326
    if (bbox.value) {
      const [minX, minY] = [bbox.value.lonMin, bbox.value.latMin]
      const [maxX, maxY] = [bbox.value.lonMax, bbox.value.latMax]
      filter.bbox = [minX, minY, maxX, maxY]
    }
  }

  // @ts-expect-error PI_NETCDF is not yet in documentFormat type
  return piProvider.timeSeriesGridUrl(filter).toString()
})

async function download() {
  if (!url.value || !canDownload.value) return

  isDownloading.value = true

  try {
    const headers = await getRequestHeaders()

    const startTime = fromDisplayDateTimeInputValue(
      startTimeInput.value,
    ).toISOString()
    const endTime = fromDisplayDateTimeInputValue(
      endTimeInput.value,
    ).toISOString()

    await downloadFileAttachment(
      url.value,
      `${props.layerName}_${startTime}_${endTime}`,
      // @ts-expect-error enum value should be added to fews-pi-requests
      'PI_NETCDF',
      headers,
    )
  } catch (error) {
    const message =
      error instanceof Error ? error.message : t('download.errors.failed')
    alertStore.addAlert({
      type: 'error',
      message,
    })
  } finally {
    isDownloading.value = false
  }
}
</script>
