<template>
  <div class="ssd-container tw:h-full" ref="ssdContainer">
    <LoadingSpinner v-if="isLoading" />
    <div :style="ssdSpacerStyle">
      <schematic-status-display
        v-if="src"
        class="ssd tw:w-full"
        :style="svgContainerStyle"
        :src="src"
        ref="svgContainer"
        @load="onLoad"
        @action="onAction"
        :transformRequestFn="createTransformRequestFn()"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import {
  addD3ZoomToSvg,
  getAspectRatio,
  getDimensions,
  isSVGElement,
} from '@/lib/svg'
import { useHorizontalScroll } from '@/services/useHorizontalScroll'
import {
  restoreBlockedStyles,
  restoreStyleAttributes,
} from '@/lib/css/blockedStyles'
import LoadingSpinner from '@/components/general/LoadingSpinner.vue'

interface Props {
  src?: string
  mobile?: boolean
  fitWidth?: boolean
  allowZooming?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  fitWidth: true,
})

const ssdContainer = useTemplateRef('ssdContainer')
const svgContainer =
  useTemplateRef<HTMLSchematicStatusDisplayElement>('svgContainer')

const emit = defineEmits(['action'])
defineExpose({ resize })

const width = ref(100)
const height = ref(100)
const margin = ref({ top: 0, left: 0 })
const aspectRatio = ref(1)
const isLoading = ref(true)
const svgContainerStyle = computed(() => ({
  height: props.allowZooming ? '100%' : undefined,
}))

const ssdSpacerStyle = computed(() => {
  return props.allowZooming
    ? {
        width: '100%',
        height: '100%',
      }
    : {
        width: width.value + 'px',
        height: height.value + 'px',
        'margin-left': margin.value.left + 'px',
        'margin-top': margin.value.top + 'px',
        'margin-bottom': margin.value.top + 'px',
      }
})

const shouldFitWidth = computed(() => !props.mobile && props.fitWidth)
watch(shouldFitWidth, setDimensions)

watch(
  () => props.src,
  () => {
    isLoading.value = true
  },
)

onMounted(() => {
  if (!props.allowZooming) {
    setupHorizontalScroll()
  }
})

// The component sets the cursor of clickable elements as soon as it has added
// the SVG. That would replace a style attribute that a strict style-src
// Content Security Policy blocked, so apply those attributes before.
watch(svgContainer, (element) => {
  if (!element) return
  element.insertBefore = function <T extends Node>(
    node: T,
    child: Node | null,
  ) {
    restoreStyleAttributes(node)
    return HTMLElement.prototype.insertBefore.call(this, node, child) as T
  }
})

let removeSvgStyles: (() => void) | undefined
onUnmounted(() => removeSvgStyles?.())

async function onLoad(): Promise<void> {
  removeSvgStyles?.()
  const svg = getSvgElement()
  removeSvgStyles = svg ? restoreBlockedStyles(svg) : undefined
  isLoading.value = false

  if (props.allowZooming) {
    setupD3Zoom()
  }

  await resize()
}

function onAction(event: CustomEvent): void {
  emit('action', event)
}

async function resize() {
  await nextTick()

  setAspectRatio()
  setDimensions()
}

function setupD3Zoom() {
  const svg = getSvgElement()
  if (!svg) return

  addD3ZoomToSvg(svg)
}

function setupHorizontalScroll() {
  const container = ssdContainer.value
  if (!container) return

  const { mouseDownHandler, mouseWheelHandler } = useHorizontalScroll()

  container.addEventListener('wheel', mouseWheelHandler, { passive: true })
  container.addEventListener('mousedown', mouseDownHandler, { passive: true })

  onUnmounted(() => {
    container.removeEventListener('wheel', mouseWheelHandler)
    container.removeEventListener('mousedown', mouseDownHandler)
  })
}

function setAspectRatio() {
  const svg = getSvgElement()
  if (!svg) return

  aspectRatio.value = getAspectRatio(svg)
}

function setDimensions() {
  if (!ssdContainer.value) return

  const dimensions = getDimensions(
    ssdContainer.value,
    aspectRatio.value,
    shouldFitWidth.value,
  )
  height.value = dimensions.height
  width.value = dimensions.width
  margin.value = dimensions.margins
}

function getSvgElement() {
  const svg = svgContainer.value?.firstChild
  if (svg && isSVGElement(svg)) {
    return svg
  }
}
</script>

<style scoped>
.ssd-container {
  display: flex;
  flex-direction: column;
  overflow-x: auto;
  overflow-y: hidden;
  white-space: nowrap;
}

.hidden {
  display: none;
}

/* The web component adds its own styles as <style> elements, which a strict
   style-src Content Security Policy blocks: display and visibility repeat
   them */
.ssd {
  display: flex;
  pointer-events: auto;
  -webkit-user-drag: none;
  user-select: none;
  -moz-user-select: none;
  -webkit-user-select: none;
  -ms-user-select: none;
}

.ssd:not(.hydrated) {
  visibility: hidden;
}

:deep(.ssd > svg) {
  pointer-events: auto;
}
</style>
