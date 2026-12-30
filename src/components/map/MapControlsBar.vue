<template>
  <template v-if="!phone">
    <slot name="overlays" />
    <slot name="layer" />
    <slot name="taskRuns" />
    <slot name="locations" :filterHost="null" />
  </template>
  <div
    v-else
    class="map-controls-bar"
    :class="{ 'map-controls-bar--in-toolbar': inToolbar }"
    :data-phone-controls="phone"
  >
    <div ref="row" class="map-controls-bar__row">
      <div class="map-controls-bar__layer" data-map-bar-layer>
        <slot name="layer" />
      </div>
      <div
        :key="phone"
        ref="others"
        class="map-controls-bar__others"
        :data-more-before="hasMoreBefore || undefined"
        :data-more-after="hasMoreAfter || undefined"
        @scroll.passive="update"
        @focusin="onFocusin"
      >
        <div ref="track" class="map-controls-bar__track">
          <!-- Only for who points: the focus slides the row by itself -->
          <button
            v-if="phone === 'row' && hasMoreAfter"
            ref="arrow"
            type="button"
            tabindex="-1"
            aria-hidden="true"
            class="map-controls-bar__arrow"
            @mousedown.prevent
            @click="slide"
          >
            <UiIcon name="mdi-chevron-right" />
          </button>
          <div class="map-controls-bar__items">
            <slot name="member" />
            <slot name="overlays" />
            <slot name="taskRuns" />
            <slot name="locations" :filterHost="filterHost" />
          </div>
        </div>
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
import { useEventListener, useResizeObserver } from '@vueuse/core'
import { ref, useTemplateRef } from 'vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import type { PhoneControls } from '@/services/usePhoneControls'

defineProps<{
  phone?: PhoneControls
  /** Each control is a part of a toolbar above the map, see `usePanelRow` */
  inToolbar?: boolean
}>()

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
const track = useTemplateRef<HTMLElement>('track')
const filterHost = useTemplateRef<HTMLElement>('filterHost')

/** As --shadow-room */
const SHADOW_ROOM = 4

const hasMoreBefore = ref(false)
const hasMoreAfter = ref(false)

const arrow = useTemplateRef<HTMLElement>('arrow')

/**
 * To the first control that is not whole beside the arrow, so that each is
 * whole once. One that is wider than that shows its other end next.
 */
function slide() {
  const element = others.value
  const end = arrow.value?.getBoundingClientRect().left
  if (!element || end === undefined) return
  const start = element.getBoundingClientRect().left + SHADOW_ROOM
  const next = [...element.querySelectorAll('.control-chip button')]
    .map((control) => control.getBoundingClientRect())
    .find(({ right }) => right > end + 1)
  const isAtStart = next && next.left <= start + 1
  const distance = isAtStart ? next.right - end : (next?.left ?? end) - start
  element.scrollBy({ left: Math.ceil(distance) })
}

function update() {
  const element = others.value
  if (!element) return
  hasMoreBefore.value = element.scrollLeft > 1
  hasMoreAfter.value =
    element.scrollLeft + element.clientWidth < element.scrollWidth - 1
}

useResizeObserver([row, others, track], update)

/** A control of the row, and not something in a sheet that it opened */
function getControl(event: Event): HTMLElement | null {
  const target = event.target as HTMLElement
  const isNoControl = '[data-name="ui-popover"], .map-controls-bar__arrow'
  if (target.closest(isNoControl)) return null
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
  --fade: 8px;
  --arrow: max(28px, var(--ui-target-size));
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

.map-controls-bar__layer > :deep(*),
.map-controls-bar__items > :deep(*),
.map-controls-bar__arrow,
.map-controls-bar__filter > :deep(*) {
  pointer-events: auto;
}

/* The narrowest phones have no room for that next to a whole control */
@media (width < 350px) {
  .map-controls-bar {
    --arrow: 28px;
  }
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
  flex: none;
}

.map-controls-bar__track {
  display: grid;
  width: max-content;
}

.map-controls-bar__items {
  display: flex;
  grid-area: 1 / 1;
  gap: 8px;
}

.map-controls-bar__items > :deep(*) {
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

.map-controls-bar--in-toolbar,
.map-controls-bar--in-toolbar
  :is(
    .map-controls-bar__row,
    .map-controls-bar__layer,
    .map-controls-bar__others,
    .map-controls-bar__track,
    .map-controls-bar__items
  ) {
  display: contents;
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
  padding: var(--shadow-room);
  overflow-x: auto;
  overscroll-behavior: contain;
  touch-action: pan-x;
  scrollbar-width: none;
  scroll-padding-inline: var(--shadow-room)
    calc(var(--arrow) + var(--shadow-room));
  pointer-events: auto;
}

@media (prefers-reduced-motion: no-preference) {
  [data-phone-controls='row'] .map-controls-bar__others {
    scroll-behavior: smooth;
  }
}

/* The room for the shadows does not show what goes on past the arrow */
[data-phone-controls='row'] .map-controls-bar__others[data-more-after] {
  clip-path: inset(0 var(--shadow-room) 0 0);
}

/* The row can be slid back. A small fade, as a control at the start is whole */
[data-phone-controls='row'] .map-controls-bar__others[data-more-before] {
  mask-image: linear-gradient(to right, transparent, #000 var(--fade));
}

/* In what slides, so that a finger on it can slide the row as well */
.map-controls-bar__arrow {
  position: sticky;
  left: calc(100% - var(--arrow));
  z-index: 1001;
  grid-area: 1 / 1;
  display: grid;
  place-items: center;
  width: var(--arrow);
  padding: 0;
  border: var(--ui-border-width) solid var(--ui-border);
  border-radius: var(--ui-radius-container);
  background: var(--ui-surface-raised);
  box-shadow: var(--ui-shadow-raised);
  color: var(--ui-on-surface);
  cursor: pointer;
}
</style>
