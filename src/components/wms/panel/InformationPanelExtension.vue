<template>
  <!-- A single tooltip for the whole grid, shown while it is expanded -->
  <UiTooltip
    type="description"
    :open="isGrid && hasHint"
    :disabled="!hasHint"
    :long-press="false"
    side="right"
  >
    <template #activator="{ props: { type: _type, ...hintProps } }">
      <fieldset
        ref="button-toggle"
        v-bind="hasHint ? hintProps : {}"
        :aria-label="label"
        class="map-control button-container"
        :class="{ 'button-container--grid': isGrid }"
        :style="gridStyle"
        @mouseenter="isHovering = true"
        @mouseleave="isHovering = false"
        @wheel="onWheel"
        @keydown="onKeydown"
      >
        <!-- In a grid, tooltips would cover neighbouring buttons -->
        <template v-for="item in items" :key="item[valueKey]">
          <UiTooltip
            v-if="isActive(item) || isExpanded"
            side="top"
            :disabled="isGrid || !$slots.tooltip"
          >
            <template #activator="{ props: tooltipProps }">
              <ExtensionButton
                v-bind="tooltipProps"
                :tabindex="isActive(item) ? 0 : -1"
                :isActive="isActive(item)"
                :value="item[valueKey]"
                :text="getButtonText(item)"
                :icon="getItemProperty(item, iconKey)"
                :activePrependIcon="isGrid ? undefined : activePrependIcon"
                :compact="isGrid"
                :data-is-active="isActive(item)"
                @click="!isActive(item) && (selection = item[valueKey])"
              />
            </template>
            <slot name="tooltip" :item="item"></slot>
          </UiTooltip>
        </template>
      </fieldset>
    </template>
    <slot name="hint" :columns="gridColumns"></slot>
  </UiTooltip>
</template>

<script
  setup
  lang="ts"
  generic="
    U extends string,
    T extends Record<ValueKey, U> &
      Partial<Record<Exclude<TextKey, undefined>, string>> &
      Partial<Record<Exclude<IconKey, undefined>, string>>,
    ValueKey extends keyof T,
    TextKey extends keyof T | undefined = undefined,
    IconKey extends keyof T | undefined = undefined
  "
>
import { useFocusWithin, useResizeObserver } from '@vueuse/core'
import { computed, nextTick, ref, useSlots, useTemplateRef, watch } from 'vue'

import { UiTooltip } from '@/components/ui/tooltip'
import ExtensionButton from '@/components/wms/panel/ExtensionButton.vue'

interface Props {
  label: string
  items: T[]
  valueKey: ValueKey
  textKey?: TextKey
  iconKey?: IconKey
  activePrependIcon?: string
  // Text of the active button when collapsed, e.g. to give more context.
  collapsedText?: string
  // Show at most this many columns in the expanded grid instead of
  // a horizontally scrolling row.
  columns?: number
}
const props = defineProps<Props>()

const selection = defineModel<U | null>({ required: true })

function isActive(item: T): boolean {
  return item[props.valueKey] === selection.value
}

const buttonContainer = useTemplateRef<HTMLFieldSetElement>('button-toggle')

const slots = useSlots()
const hasHint = computed(() => slots.hint !== undefined)

const isHovering = ref<boolean>(false)
const { focused } = useFocusWithin(buttonContainer)
const isExpanded = computed<boolean>(() => isHovering.value || focused.value)

const isGrid = computed<boolean>(
  () => props.columns !== undefined && isExpanded.value,
)
const gridColumns = ref(props.columns ?? 1)
const gridStyle = computed(() =>
  isGrid.value
    ? { gridTemplateColumns: `repeat(${gridColumns.value}, 1fr)` }
    : undefined,
)

const mapBounds = computed(() =>
  buttonContainer.value?.closest<HTMLElement>(
    '.spatial-map-header, .maplibregl-map',
  ),
)

function fitGrid() {
  const grid = buttonContainer.value
  if (!grid || !isGrid.value || !props.columns) return
  const right =
    mapBounds.value?.getBoundingClientRect().right ?? window.innerWidth
  const border = grid.offsetWidth - grid.clientWidth
  const available = right - grid.getBoundingClientRect().left - border - 8
  // Equal-width tracks at max-content give the widest member's natural width.
  const cellWidth = Math.ceil(grid.clientWidth / gridColumns.value)
  if (!cellWidth) return
  gridColumns.value = Math.max(
    1,
    Math.min(
      props.columns,
      props.items.length,
      Math.floor(available / cellWidth),
    ),
  )
}

useResizeObserver([buttonContainer, mapBounds], () => {
  // Resizing the observed grid inside the callback triggers a ResizeObserver loop.
  if (isGrid.value) requestAnimationFrame(fitGrid)
})

watch(isExpanded, async (newIsExpanded) => {
  if (!newIsExpanded) return
  await nextTick()
  if (isGrid.value) return fitGrid()

  // Scroll the selected button of an expanded row into view.
  const button = buttonContainer.value?.querySelector<HTMLButtonElement>(
    'button[data-is-active="true"]',
  )
  if (!button) return
  button.scrollIntoView({
    behavior: 'instant',
    inline: 'center',
  })
})

function getButtonText(item: T): string | undefined {
  if (isActive(item) && !isExpanded.value && props.collapsedText) {
    return props.collapsedText
  }
  return getItemProperty(item, props.textKey)
}

function getItemProperty(item: T, key?: TextKey | IconKey): string | undefined {
  if (key === undefined) return undefined
  return item[key]
}

// Select the item at the given offset from the active item, e.g. -1 for the
// previous item. Returns false if there is no item at that offset.
async function selectRelative(
  step: number,
  { focus }: { focus: boolean },
): Promise<boolean> {
  const activeIndex = props.items.findIndex(isActive)
  const nextItem = props.items[activeIndex + step]
  if (activeIndex === -1 || nextItem === undefined) return false

  selection.value = nextItem[props.valueKey]
  if (focus) {
    await nextTick()
    buttonContainer.value
      ?.querySelector<HTMLButtonElement>('button[data-is-active="true"]')
      ?.focus()
  }
  return true
}

/**
 * Focuses the active button, or the first one. Focus expands the extension,
 * after which the arrow keys select an item.
 */
function focus(): void {
  const container = buttonContainer.value
  const button =
    container?.querySelector<HTMLButtonElement>(
      'button[data-is-active="true"]',
    ) ?? container?.querySelector<HTMLButtonElement>('button')
  button?.focus()
}

defineExpose({ focus })

// Arrow keys select the previous or next item, and in a grid also the item in
// the row above or below. Focus moves along so the selection stays visible.
async function onKeydown(event: KeyboardEvent): Promise<void> {
  const rowStep = isGrid.value ? gridColumns.value : undefined
  const steps: Record<string, number | undefined> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: rowStep === undefined ? undefined : -rowStep,
    ArrowDown: rowStep,
  }
  const step = steps[event.key]
  if (step === undefined) return

  // Also prevent scrolling the page when there is no item in this direction.
  event.preventDefault()
  await selectRelative(step, { focus: true })
}

// Scroll distance in pixels for a single step through the grid. A mouse wheel
// notch is at least this distance and steps once, the small amounts of a
// trackpad are accumulated.
const WHEEL_STEP_DISTANCE = 40
let wheelDistance = 0

// Wheel deltas can be in pixels, lines or pages, depending on the browser and
// device.
function getWheelDelta(event: WheelEvent, pageSize: number): number {
  // Use the dominant direction, e.g. for horizontal scrolling on a trackpad.
  const delta =
    Math.abs(event.deltaX) > Math.abs(event.deltaY)
      ? event.deltaX
      : event.deltaY
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return delta * 16
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return delta * pageSize
  return delta
}

// In a grid, the wheel walks through the items in order. In a row, the wheel
// scrolls the row horizontally. In both cases the wheel event does not reach
// the map below.
async function onWheel(event: WheelEvent): Promise<void> {
  const container = buttonContainer.value
  if (container === null) return
  event.preventDefault()

  const delta = getWheelDelta(event, container.clientWidth)
  if (!isGrid.value) {
    container.scrollLeft += delta
    return
  }

  // Reset when changing direction, so the selection responds immediately.
  if (Math.sign(delta) !== Math.sign(wheelDistance)) wheelDistance = 0
  wheelDistance += delta
  if (Math.abs(wheelDistance) < WHEEL_STEP_DISTANCE) return
  wheelDistance = 0
  await selectRelative(Math.sign(delta), { focus: focused.value })
}
</script>

<style scoped>
.button-container {
  display: flex;
  max-width: 400px;
  overflow-x: auto;
  scrollbar-width: none;
}

.button-container.button-container--grid {
  display: grid;
  grid-auto-rows: max(var(--ui-control-height-sm), var(--ui-target-size));
  width: max-content;
  max-width: none;
  height: auto;
  /* Opaque, the labels of the map below would mix with the numbers */
  background: var(--ui-surface-raised);
}

.button-container > * {
  flex-shrink: 0;
}
</style>
