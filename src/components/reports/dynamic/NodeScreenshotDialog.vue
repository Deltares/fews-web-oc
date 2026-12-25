<template>
  <UiDialog
    v-model:open="open"
    :fullscreen="mobile"
    :max-width="1200"
    :initial-focus="focusNodeField"
    :title="t('dynamicReport.screenshotTitle')"
    ><div ref="captureContent" class="capture-content">
      <p class="tw:mb-3">{{ t('dynamicReport.screenshotInstructions') }}</p>
      <UiAutocomplete
        :model-value="selectedNodeId"
        :items="nodeItems"
        :label="t('dynamicReport.selectNode')"
        @update:model-value="onSelectNode"
      />
      <div class="tw:flex tw:gap-2 tw:mt-2">
        <UiSelect
          :model-value="String(aspectRatio)"
          @update:model-value="
            (value) => {
              if (value) aspectRatio = Number(value)
            }
          "
          :items="aspectRatioPresets"
          :label="t('dynamicReport.screenshotAspectRatio')"
          :disabled="busy"
        />
        <UiSelect
          :model-value="String(screenshotWidth)"
          @update:model-value="
            (value) => {
              if (value) screenshotWidth = Number(value)
            }
          "
          :items="sizePresets"
          :label="t('dynamicReport.screenshotSize')"
          :disabled="busy"
        />
      </div>
      <UiAlert v-if="error" type="error" class="tw:mt-2">{{ error }}</UiAlert>
      <div ref="previewArea" class="preview-area tw:mt-2">
        <div
          v-if="selectedNode && layerName !== undefined"
          ref="preview"
          class="preview preview-fixed-ratio"
          :style="{
            aspectRatio,
            '--preview-aspect-ratio': aspectRatio,
            '--preview-max-height': `${previewAreaHeight}px`,
          }"
        >
          <SpatialDisplay
            ref="spatialDisplay"
            :key="selectedNode.id"
            :topology-node="selectedNode"
            :layer-name="layerName"
            :settings="settings"
            :report-time="reportDate"
            independent-context
            @navigate="onNavigate"
          >
            <template #map>
              <MapCaptureTarget @change="map = $event" />
            </template>
            <template #after-date>
              <ReportTimeChip
                v-if="!isNarrow"
                class="tw:ms-2"
                :status="timeStatus"
              />
            </template>
          </SpatialDisplay>
        </div>
      </div>
      <div
        v-if="previewCaption"
        class="tw:mt-2 tw:flex tw:flex-wrap tw:items-center tw:gap-2"
      >
        <span class="tw:text-(--ui-muted)" data-testid="screenshot-caption">
          {{
            t('dynamicReport.screenshotCaptionPreview', {
              caption: previewCaption,
            })
          }}
        </span>
        <ReportTimeChip v-if="isNarrow" :status="timeStatus" />
      </div>
    </div>
    <template #actions>
      <output
        class="tw:flex-1 tw:text-(--ui-muted)"
        data-testid="screenshot-blocker"
      >
        <span :id="blockerId">{{
          shownBlocker ? t(blockerTexts[shownBlocker]) : ''
        }}</span>
      </output>
      <UiButton @click="open = false">{{ t('common.cancel') }}</UiButton>
      <UiButton
        variant="filled"
        prepend-icon="mdi-camera"
        :disabled="!canCapture"
        :aria-describedby="blockerId"
        :loading="busy"
        @click="capture"
        >{{ t('dynamicReport.addScreenshot') }}</UiButton
      >
    </template></UiDialog
  >
</template>

<script setup lang="ts">
import UiSelect, {
  type UiSelectValue,
} from '@/components/ui/select/UiSelect.vue'
import UiDialog from '@/components/ui/dialog/UiDialog.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiAutocomplete from '@/components/ui/select/UiAutocomplete.vue'
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import {
  computed,
  nextTick,
  ref,
  shallowRef,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import type { Map } from 'maplibre-gl'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import { getLayerNameForNode } from '@/lib/topology/displayTabs'
import { captureNodeScreenshot } from '@/lib/dynamic-report/screenshot'
import {
  collectMapNodes,
  formatReportTimeStatus,
  formatScreenshotCaption,
  formatScreenshotNodeLabel,
  resolveInitialScreenshotNodeId,
  type ScreenshotBlocker,
} from '@/lib/dynamic-report/screenshotDialog'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import SpatialDisplay from '@/components/spatialdisplay/SpatialDisplay.vue'
import ReportTimeChip from './ReportTimeChip.vue'
import MapCaptureTarget from '@/components/map/MapCaptureTarget.vue'
import type { NavigateRoute } from '@/lib/router'
import { useElementSize, useStorage, useTimeoutFn } from '@vueuse/core'
import { isEqual } from 'lodash-es'
import { useBreakpoints } from '@/services/useBreakpoints'
import { useDashboardMapNodeIds } from '@/services/useDashboardMap'
import { provideMapSync } from '@/services/useMapSync'
import {
  provideSelectedElevation,
  useSelectedElevation,
} from '@/services/useSelectedElevation'

interface Props {
  settings: ComponentSettings
  initialNodeId?: string
  reportTime?: string
}
const props = defineProps<Props>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{
  capture: [image: Blob, label: string, caption: string]
}>()

// The map of the dialog does not move the maps of the dashboard behind it or
// change their depth. It starts at the depth of the dashboard.
const dashboardElevation = useSelectedElevation()
const elevation = provideSelectedElevation()
watch(dashboardElevation, (value) => (elevation.value = value), {
  immediate: true,
})
provideMapSync()

const { t } = useI18n()
const { mobile } = useBreakpoints()
const store = useTopologyNodesStore()
const dashboardMapNodeIds = useDashboardMapNodeIds()
const sessionLastNodeId = useStorage(
  'weboc-screenshot-last-node-id',
  '',
  sessionStorage,
)
const lastCapturedNodeId = ref<string>()
const captureContent = useTemplateRef<HTMLDivElement>('captureContent')
const preview = useTemplateRef<HTMLDivElement>('preview')
const previewArea = useTemplateRef<HTMLDivElement>('previewArea')
const { height: previewAreaHeight } = useElementSize(previewArea)
const spatialDisplay =
  useTemplateRef<InstanceType<typeof SpatialDisplay>>('spatialDisplay')
const selectedNodeId = ref<string>()
const map = shallowRef<Map>()
const layerName = ref<string>()
const busy = ref(false)
const error = ref('')
const screenshotWidth = ref(1920)
const aspectRatio = ref(16 / 9)
const aspectRatioPresets = computed(() => [
  { label: '16:9', value: String(16 / 9) },
  { label: '4:3', value: String(4 / 3) },
  { label: '1:1', value: String(1) },
  { label: '3:4', value: String(3 / 4) },
])
const sizePresets = computed(() => {
  const ratio = aspectRatio.value
  return [
    { key: 'screenshotSizeSmall', width: 640 },
    { key: 'screenshotSizeMedium', width: 1280 },
    { key: 'screenshotSizeLarge', width: 1920 },
  ].map(({ key, width }) => ({
    label: t(`dynamicReport.${key}`, {
      size: `${width} × ${Math.round(width / ratio)}`,
    }),
    value: String(width),
  }))
})

const reportDate = computed(() => {
  if (!props.reportTime) return undefined
  const date = new Date(props.reportTime)
  return Number.isNaN(date.getTime()) ? undefined : date
})

const mapNodeEntries = computed(() => collectMapNodes(store.nodes))
const nodes = computed(() => mapNodeEntries.value.map((entry) => entry.node))
const nodeItems = computed(() =>
  mapNodeEntries.value.map((entry) => ({
    label: formatScreenshotNodeLabel(entry, {
      dashboardMapNodeIds: dashboardMapNodeIds.value,
      mapOfDashboardLabel: t('dynamicReport.mapOfThisDashboard'),
    }),
    value: entry.node.id,
  })),
)
const selectedNode = computed(() =>
  nodes.value.find((node) => node.id === selectedNodeId.value),
)

const screenshotState = computed(() =>
  spatialDisplay.value?.getScreenshotState(),
)
const blocker = computed(() =>
  map.value ? screenshotState.value?.blocker : undefined,
)
// The reason appears late, so quick steps in time do not make it flicker, but
// disappears at once
const shownBlocker = ref<ScreenshotBlocker>()
const { start: showBlockerLater, stop: cancelShowBlocker } = useTimeoutFn(
  () => (shownBlocker.value = blocker.value),
  500,
  { immediate: false },
)
watch(blocker, (reason) => {
  if (reason) {
    showBlockerLater()
  } else {
    cancelShowBlocker()
    shownBlocker.value = undefined
  }
})
const blockerTexts = {
  loading: 'dynamicReport.screenshotBlockedLoading',
  noTimes: 'dynamicReport.screenshotBlockedNoTimes',
  hidden: 'dynamicReport.screenshotBlockedHidden',
  failed: 'dynamicReport.screenshotBlockedFailed',
  legendFailed: 'dynamicReport.screenshotBlockedLegendFailed',
}
const blockerId = useId()
const previewContext = computed(() => screenshotState.value?.context)
const previewCaption = computed(() => {
  const context = previewContext.value
  if (!selectedNode.value || !context) return ''
  return formatScreenshotCaption(
    selectedNode.value.name ?? selectedNode.value.id,
    context,
    t,
  )
})

const timeStatus = computed(() =>
  reportDate.value && previewContext.value
    ? formatReportTimeStatus(
        new Date(previewContext.value.validTime),
        reportDate.value,
        t,
      )
    : undefined,
)
// In a narrow preview the status does not fit next to the time of the slider
const NARROW_PREVIEW_PX = 720
const { width: previewWidth } = useElementSize(preview)
const isNarrow = computed(() => previewWidth.value < NARROW_PREVIEW_PX)

function focusNodeField() {
  // The field of the node is the first one
  return captureContent.value?.querySelector('input') ?? null
}

function onSelectNode(value: UiSelectValue) {
  if (typeof value !== 'string' || !value) return
  selectedNodeId.value = value
  sessionLastNodeId.value = value
}

watch(open, (isOpen) => {
  if (!isOpen) {
    map.value = undefined
    layerName.value = undefined
    return
  }
  error.value = ''
  selectedNodeId.value = resolveInitialScreenshotNodeId({
    roots: store.nodes,
    mapNodes: nodes.value,
    dashboardMapNodeIds: dashboardMapNodeIds.value,
    initialNodeId: props.initialNodeId,
    lastCapturedNodeId: lastCapturedNodeId.value,
    sessionNodeId: sessionLastNodeId.value || undefined,
  })
})

let selectionVersion = 0
watch(aspectRatio, async () => {
  selectionVersion++
  await nextTick()
  map.value?.resize()
})
watch(
  [selectedNode, open],
  async ([node, isOpen]) => {
    const version = ++selectionVersion
    map.value = undefined
    layerName.value = undefined
    error.value = ''
    if (!node || !isOpen) return
    try {
      const layer = await getLayerNameForNode(node)
      if (version === selectionVersion) layerName.value = layer
    } catch (cause) {
      if (version !== selectionVersion) return
      console.error('Failed to load the screenshot node map', cause)
      error.value = t('dynamicReport.screenshotMapFailed')
    }
  },
  { flush: 'sync' },
)

function onNavigate(route: NavigateRoute) {
  selectionVersion++
  const params = route.params
  if (typeof params?.layerName === 'string') layerName.value = params.layerName
}

const canCapture = computed(
  () =>
    !!map.value &&
    !busy.value &&
    !!previewContext.value &&
    !screenshotState.value?.blocker,
)

async function capture() {
  const currentMap = map.value
  const node = selectedNode.value
  const context = previewContext.value
  if (!canCapture.value || !currentMap || !node || !context) return
  const version = selectionVersion
  const selectedWidth = screenshotWidth.value
  busy.value = true
  error.value = ''
  try {
    const nodeName = node.name ?? node.id
    const caption = formatScreenshotCaption(nodeName, context, t)
    const image = await captureNodeScreenshot(currentMap, {
      legend:
        preview.value?.querySelector<HTMLElement>('.colourbar-container') ??
        undefined,
      width: selectedWidth,
      isCurrent: () =>
        !screenshotState.value?.blocker &&
        isEqual(previewContext.value, context),
    })
    if (version !== selectionVersion || currentMap !== map.value || !open.value)
      return
    lastCapturedNodeId.value = node.id
    emit('capture', image, nodeName, caption)
    open.value = false
  } catch (cause) {
    console.error('Failed to capture node screenshot', cause)
    if (version === selectionVersion && open.value) {
      error.value = t('dynamicReport.screenshotCaptureFailed')
    }
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.capture-content {
  height: calc(100dvh - 11rem);
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
  /* Room for the focus ring of the fields */
  margin-inline: -4px;
  padding-inline: 4px;
}
.capture-content > :not(.preview-area) {
  flex: 0 0 auto;
}
.preview-area {
  flex: 1 0 160px;
  min-height: 160px;
}
.preview {
  height: 100%;
  min-height: 0;
  margin-inline: auto;
}
.preview-fixed-ratio {
  height: auto;
  width: min(
    100%,
    calc(var(--preview-max-height) * var(--preview-aspect-ratio))
  );
}
</style>
