<template>
  <template v-if="!phone">
    <slot name="overlays" />
    <slot name="layer" />
    <slot name="taskRuns" />
    <slot name="locations" :filterHost="null" />
  </template>
  <div v-else class="map-controls-bar" :data-phone-controls="phone">
    <div ref="row" class="map-controls-bar__row">
      <div class="map-controls-bar__layer" data-map-bar-layer>
        <slot name="layer" />
      </div>
      <div
        :key="phone"
        ref="others"
        class="map-controls-bar__others"
        :style="{ '--cut-inset': `${cutInset}px` }"
        :data-more-before="hasMoreBefore || undefined"
        :data-more-after="hasMoreAfter || undefined"
        @scroll.passive="update"
        @focusin="onFocusin"
      >
        <slot name="member" />
        <slot name="overlays" />
        <slot name="taskRuns" />
        <slot name="locations" :filterHost="filterHost" />
      </div>
    </div>
    <!-- What the filters hide has a line of its own, which does not slide -->
    <div ref="filterHost" class="map-controls-bar__filter" />
  </div>
</template>

<script setup lang="ts">
/**
 * The controls of the layers and the locations over the map. On a phone they
 * are on one row: `button` has one button for all of the layer, and `row` a
 * row of which the layer stays in place and the others slide when they do not
 * fit.
 */
import {
  useEventListener,
  useMutationObserver,
  useResizeObserver,
} from '@vueuse/core'
import { ref, shallowRef, useTemplateRef } from 'vue'
import { getCutInset } from '@/lib/map/slidingRow'
import type { PhoneControls } from '@/services/usePhoneControls'

defineProps<{ phone?: PhoneControls }>()

defineSlots<{
  layer(): unknown
  overlays(): unknown
  /** Only in the row, elsewhere it is a part of the layer */
  member(): unknown
  taskRuns(): unknown
  /** What says that locations are hidden goes to `filterHost` when it is there */
  locations(props: { filterHost: HTMLElement | null }): unknown
}>()

const row = useTemplateRef<HTMLElement>('row')
const others = useTemplateRef<HTMLElement>('others')
const filterHost = useTemplateRef<HTMLElement>('filterHost')

const cutInset = ref(0)
const hasMoreBefore = ref(false)
const hasMoreAfter = ref(false)
const items = shallowRef<HTMLElement[]>([])

function update() {
  const element = others.value
  if (!element) return
  // Not the probe of the locations, which is out of the flow
  items.value = [...element.children].filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement &&
      getComputedStyle(child).position !== 'absolute',
  )
  const { left, width } = element.getBoundingClientRect()
  const start = left - element.scrollLeft
  // What is on the page now, which can be behind `cutInset`
  const inset = Number.parseFloat(
    element.style.getPropertyValue('--cut-inset') || '0',
  )
  cutInset.value = getCutInset(
    width + inset,
    items.value.map((item) => {
      const box = item.getBoundingClientRect()
      return { start: box.left - start, end: box.right - start }
    }),
  )
  hasMoreBefore.value = element.scrollLeft > 1
  hasMoreAfter.value =
    element.scrollLeft + element.clientWidth < element.scrollWidth - 1
}

useResizeObserver(row, update)
useResizeObserver(others, update)
useResizeObserver(items, update)
useMutationObserver(others, update, { childList: true })

/** A control of the row, and not something in a sheet that it opened */
function getControl(event: Event): HTMLElement | null {
  const target = event.target as HTMLElement
  if (target.closest('[data-name="ui-popover"]')) return null
  return target.closest('button')
}

function onFocusin(event: FocusEvent) {
  const control = getControl(event)
  // Not under a finger or a pointer: the click has to land where it began
  if (control?.matches(':focus-visible')) reveal(control)
}

// A control that is cut off comes into view when it is used. It has its own
// action, also from the keyboard; this only moves the row.
useEventListener(others, 'click', (event) => {
  const control = getControl(event)
  if (control) reveal(control)
})

function reveal(control: HTMLElement) {
  control.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
</script>

<style scoped>
.map-controls-bar {
  --shadow-room: 4px;
  --fade: 20px;
  display: flex;
  flex: 1 1 100%;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
  /* The map can be moved between the controls */
  pointer-events: none;
}

.map-controls-bar__row {
  display: flex;
  max-width: 100%;
}

.map-controls-bar__row > * > :deep(*),
.map-controls-bar__filter > :deep(*) {
  pointer-events: auto;
}

/* The name of the layer gives way first, see InformationPanel */
.map-controls-bar__layer {
  flex: 0 1000 auto;
  margin-inline-end: 8px;
}

.map-controls-bar__layer:empty {
  display: none;
}

.map-controls-bar__others {
  display: flex;
  gap: 8px;
}

.map-controls-bar__others > :deep(*) {
  flex: none;
  /* Not a share of the row, whose width follows from what is in it */
  max-width: none;
}

.map-controls-bar__filter {
  max-width: 100%;
}

.map-controls-bar__filter:empty {
  display: none;
}

[data-phone-controls='button'] .map-controls-bar__layer {
  min-width: 0;
}

/* As narrow as the name of the layer can become, then the others slide */
[data-phone-controls='row'] .map-controls-bar__layer {
  --least-title: 4.5em;
}

[data-phone-controls='row']
  .map-controls-bar__layer
  > :deep(.control-chip--container) {
  width: auto;
}

/* The period says enough without its icon */
[data-phone-controls='row']
  .map-controls-bar__layer
  :deep(.aggregation-select__icon) {
  display: none;
}

/* What slides also cuts off the shadows, so they get room */
[data-phone-controls='row'] .map-controls-bar__others {
  flex: 0 1 auto;
  min-width: 0;
  margin: calc(-1 * var(--shadow-room));
  margin-inline-end: calc(var(--cut-inset) - var(--shadow-room));
  padding: var(--shadow-room);
  overflow-x: auto;
  overscroll-behavior: contain;
  touch-action: pan-x;
  scrollbar-width: none;
  scroll-padding-inline: var(--fade);
  pointer-events: auto;
}

[data-phone-controls='row']
  .map-controls-bar__others:is([data-more-before], [data-more-after]) {
  --before: 0px;
  --after: 0px;
  mask-image: linear-gradient(
    to right,
    transparent,
    #000 var(--before),
    #000 calc(100% - var(--after)),
    transparent
  );
}

[data-phone-controls='row'] .map-controls-bar__others[data-more-before] {
  --before: var(--fade);
}

[data-phone-controls='row'] .map-controls-bar__others[data-more-after] {
  --after: var(--fade);
}
</style>
