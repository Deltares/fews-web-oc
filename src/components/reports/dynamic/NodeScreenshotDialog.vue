<template>
  <UiDialog
    v-model:open="open"
    :fullscreen="mobile"
    :max-width="1200"
    :title="t('dynamicReport.screenshotTitle')"
    ><div class="capture-content">
      <p class="tw:mb-3">{{ t('dynamicReport.screenshotInstructions') }}</p>
      <UiAutocomplete
        v-model="selectedNodeId"
        :items="nodeItems"
        :label="t('dynamicReport.selectNode')"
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
            independent-context
            @navigate="onNavigate"
          >
            <template #map>
              <MapCaptureTarget @change="map = $event" />
            </template>
          </SpatialDisplay>
        </div>
      </div>
    </div>
    <template #actions>
      <div class="tw:flex-1" />
      <UiButton @click="open = false">{{ t('common.cancel') }}</UiButton>
      <UiButton
        variant="filled"
        prepend-icon="mdi-camera"
        :disabled="!map || busy"
        :loading="busy"
        @click="capture"
        >{{ t('dynamicReport.addScreenshot') }}</UiButton
      >
    </template></UiDialog
  >
</template>

<script setup lang="ts">
import UiSelect from '@/components/ui/select/UiSelect.vue'
import UiDialog from '@/components/ui/dialog/UiDialog.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiAutocomplete from '@/components/ui/select/UiAutocomplete.vue'
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import type { Map } from 'maplibre-gl'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import { nodeHasMap } from '@/lib/topology/nodes'
import { getLayerNameForNode } from '@/lib/topology/displayTabs'
import { captureNodeScreenshot } from '@/lib/dynamic-report/screenshot'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import SpatialDisplay from '@/components/spatialdisplay/SpatialDisplay.vue'
import MapCaptureTarget from '@/components/map/MapCaptureTarget.vue'
import type { NavigateRoute } from '@/lib/router'
import { useElementSize } from '@vueuse/core'
import { useBreakpoints } from '@/services/useBreakpoints'

interface Props {
  settings: ComponentSettings
  initialNodeId?: string
}
const props = defineProps<Props>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{
  capture: [image: Blob, label: string, caption: string]
}>()
const { t } = useI18n()
const { mobile } = useBreakpoints()
const store = useTopologyNodesStore()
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

const nodes = computed(() => {
  const result: TopologyNode[] = []
  function collect(items: TopologyNode[]) {
    for (const node of items) {
      if (nodeHasMap(node)) result.push(node)
      if (node.topologyNodes) collect(node.topologyNodes)
    }
  }
  collect(store.nodes)
  return result
})
const nodeItems = computed(() =>
  nodes.value.map((node) => ({ label: node.name ?? node.id, value: node.id })),
)
const selectedNode = computed(() =>
  nodes.value.find((node) => node.id === selectedNodeId.value),
)

watch(open, (isOpen) => {
  if (!isOpen) {
    map.value = undefined
    layerName.value = undefined
    return
  }
  error.value = ''
  selectedNodeId.value = nodes.value.some(
    (node) => node.id === props.initialNodeId,
  )
    ? props.initialNodeId
    : nodes.value[0]?.id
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

async function capture() {
  const currentMap = map.value
  const node = selectedNode.value
  if (!currentMap || !node) return
  const version = selectionVersion
  const selectedWidth = screenshotWidth.value
  busy.value = true
  error.value = ''
  try {
    const context = spatialDisplay.value?.getScreenshotContext()
    if (!context) throw new Error('The screenshot data layer is not ready')
    const caption = t('dynamicReport.screenshotCaption', {
      node: node.name ?? node.id,
      source: context.source,
      validTime: context.validTime,
    })
    const image = await captureNodeScreenshot(currentMap, {
      legend:
        preview.value?.querySelector<HTMLElement>('.colourbar-container') ??
        undefined,
      width: selectedWidth,
    })
    if (version !== selectionVersion || currentMap !== map.value || !open.value)
      return
    const latestContext = spatialDisplay.value?.getScreenshotContext()
    if (
      latestContext?.source !== context.source ||
      latestContext?.validTime !== context.validTime
    )
      throw new Error(
        'The screenshot data layer or valid time changed during capture',
      )
    emit('capture', image, node.name ?? node.id, caption)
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
