<template>
  <div class="ssd-container tw:h-full" ref="ssdContainer">
    <LoadingSpinner v-if="isLoading" :delay="isTimeBusy ? 2000 : 500" />
    <div :style="ssdSpacerStyle">
      <schematic-status-display
        v-if="src"
        class="ssd tw:w-full"
        :style="svgContainerStyle"
        :src="src"
        ref="svgContainer"
        @load="onLoad"
        @loadError="onLoadError"
        @action="onAction"
        @actionError="onActionError"
        :transformRequestFn="transformRequest"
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
  getSvgContainerSizes,
  getZoomTransform,
  isSVGElement,
} from '@/lib/svg'
import { createClickOutcomes, type ClickOutcome } from '@/lib/ssd/clickOutcomes'
import {
  FEWS_NAMESPACE,
  type SsdActionResult,
} from '@deltares/fews-ssd-requests'
import type { SchematicStatusDisplayCustomEvent } from '@deltares/fews-ssd-webcomponent/loader'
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
  isLoading?: boolean
  /** While the time plays, the spinner is only for a drawing that takes long */
  isTimeBusy?: boolean
  /** The drawing is of now: it always comes from the server, not the cache */
  isLive?: boolean
  /** The height of the line that is over the top of the display */
  lineHeight?: number
}

export interface SsdActionEventPayload {
  objectId: string
  panelId: string
  clickType: string
  results: SsdActionResult[]
}

const props = withDefaults(defineProps<Props>(), {
  fitWidth: true,
})

const ssdContainer = useTemplateRef('ssdContainer')
const svgContainer =
  useTemplateRef<HTMLSchematicStatusDisplayElement>('svgContainer')

const emit = defineEmits<{
  action: [event: CustomEvent<SsdActionEventPayload>]
  /** Nothing came of a click, as its action could not be loaded */
  actionFailed: [objectId: string]
  /** The address of what is drawn now */
  load: [src: string]
  /** The address of what could not be loaded; the former drawing stays */
  loadError: [src: string]
}>()
defineExpose({
  resize,
  /** Loads the same drawing again, from the server */
  refresh: () => svgContainer.value?.refresh?.(),
})

const width = ref(100)
const height = ref(100)
const margin = ref({ top: 0, left: 0 })
const aspectRatio = ref(1)
const inset = ref(0)
const svgContainerStyle = computed(() => ({
  height: props.allowZooming ? '100%' : undefined,
}))

const ssdSpacerStyle = computed(() => {
  return props.allowZooming
    ? {
        width: '100%',
        height: `calc(100% - ${inset.value}px)`,
        'margin-top': inset.value + 'px',
      }
    : {
        width: width.value + 'px',
        height: height.value + 'px',
        'margin-left': margin.value.left + 'px',
        'margin-top': margin.value.top + inset.value + 'px',
        'margin-bottom': margin.value.top + 'px',
      }
})

const shouldFitWidth = computed(() => !props.mobile && props.fitWidth)
watch([shouldFitWidth, () => props.lineHeight], setDimensions)

const transformWithHeaders = createTransformRequestFn()
async function transformRequest(request: Request): Promise<Request> {
  const query = new URL(request.url).searchParams
  if (query.get('request') === 'GetAction') {
    clickOutcomes.onAsked({
      panelId: query.get('ssd') ?? '',
      objectId: query.get('objectid') ?? '',
      clickType: query.get('action') ?? '',
    })
  }
  const transformed = await transformWithHeaders(request)
  const isDrawing = query.get('request') === 'GetDisplay'
  return props.isLive && isDrawing
    ? new Request(transformed, { cache: 'reload' })
    : transformed
}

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
    formerView = getView()
    return HTMLElement.prototype.insertBefore.call(this, node, child) as T
  }
})

let removeSvgStyles: (() => void) | undefined
onUnmounted(() => removeSvgStyles?.())

/** How the user looks at the drawing, as far as the next one can keep it */
interface View {
  size: string
  transform?: ReturnType<typeof getZoomTransform>
  focusedId?: string
}
/** Of the drawing before this one */
let formerView: View | undefined

function getSize(svg: SVGElement): string {
  return JSON.stringify(getSvgContainerSizes(svg))
}

function getView(): View | undefined {
  const svg = getSvgElement()
  if (!svg) return undefined
  const focused = document.activeElement
  return {
    size: getSize(svg),
    transform: props.allowZooming ? getZoomTransform(svg) : undefined,
    focusedId:
      focused && svg.contains(focused)
        ? (focused.getAttributeNS(FEWS_NAMESPACE, 'id') ?? undefined)
        : undefined,
  }
}

function restoreFocus(svg: SVGElement, id: string) {
  const objects = [...svg.querySelectorAll<SVGElement>('[tabindex]')]
  objects
    .find((object) => object.getAttributeNS(FEWS_NAMESPACE, 'id') === id)
    ?.focus({ preventScroll: true })
}

// In the task that replaces the drawing, so it is never seen without the zoom
async function onLoad(
  event: Event | CustomEvent<{ src: string }>,
): Promise<void> {
  removeSvgStyles?.()
  const svg = getSvgElement()
  removeSvgStyles = svg ? restoreBlockedStyles(svg) : undefined

  if (svg) {
    const isSameSize = formerView?.size === getSize(svg)
    if (props.allowZooming) {
      addD3ZoomToSvg(svg, isSameSize ? formerView?.transform : undefined)
    } else if (formerView && !isSameSize && ssdContainer.value) {
      ssdContainer.value.scrollLeft = 0
    }
    if (formerView?.focusedId) restoreFocus(svg, formerView.focusedId)
  }
  formerView = undefined
  if ('detail' in event) emit('load', event.detail.src)

  await resize()
}

function onLoadError(
  event: SchematicStatusDisplayCustomEvent<{ src: string }>,
): void {
  emit('loadError', event.detail.src)
}

const clickOutcomes = createClickOutcomes((objectId) =>
  emit('actionFailed', objectId),
)
onUnmounted(clickOutcomes.stop)

type ActionOfClick = Omit<SsdActionEventPayload, 'results'>

function onOutcome(action: ActionOfClick, outcome: ClickOutcome) {
  // As the address of the request has them
  const asInAddress = (id: string) =>
    new URLSearchParams(`id=${id}`).get('id') ?? ''
  const panelId = asInAddress(action.panelId)
  const objectId = asInAddress(action.objectId)
  clickOutcomes.onOutcome({ ...action, panelId, objectId }, outcome)
}

function onAction(event: CustomEvent<SsdActionEventPayload>): void {
  const hasResults = event.detail.results.length > 0
  onOutcome(event.detail, hasResults ? 'worked' : 'nothing')
  emit('action', event)
}

function onActionError(
  event: SchematicStatusDisplayCustomEvent<ActionOfClick>,
): void {
  onOutcome(event.detail, 'failed')
}

async function resize() {
  await nextTick()

  setAspectRatio()
  setDimensions()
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
  const container = ssdContainer.value
  if (!container) return

  inset.value = getInset(container)
  const dimensions = getDimensions(
    container,
    aspectRatio.value,
    shouldFitWidth.value,
    inset.value,
  )
  height.value = dimensions.height
  width.value = dimensions.width
  margin.value = dimensions.margins
}

/** The drawing only gives way to the line when it would be under it */
function getInset(container: HTMLElement): number {
  const { lineHeight = 0 } = props
  const { clientHeight, offsetWidth } = container
  const isWidthFit = props.allowZooming || shouldFitWidth.value
  const drawnHeight = isWidthFit
    ? Math.min(clientHeight, offsetWidth / aspectRatio.value)
    : clientHeight
  return (clientHeight - drawnHeight) / 2 >= lineHeight ? 0 : lineHeight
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
