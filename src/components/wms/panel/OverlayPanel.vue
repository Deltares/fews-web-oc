<template>
  <div class="overlay-panel">
    <div :class="listSubheaderClasses">{{ title ?? t('wms.layers') }}</div>
    <SortableRoot
      v-slot="{ state }"
      :value="keys"
      :class="listClasses"
      @value-change="commit"
    >
      <SortableItem
        v-for="element in ordered(state.order)"
        :key="keyOf(element)"
        :value="keyOf(element)"
        class="overlay-panel__item"
      >
        <SortableHandle
          :value="keyOf(element)"
          class="drag-handle"
          :class="focusRingClasses()"
          :aria-label="t('wms.reorder', { layer: getTitle(element) })"
          :aria-description="t('wms.reorderHelp')"
        >
          <UiIcon name="mdi-drag-vertical" />
        </SortableHandle>
        <template v-if="element.type !== 'gridLayer'">
          <UiCheckbox
            :model-value="element.visible"
            :label="getTitle(element)"
            :title="getTitle(element)"
            class="overlay-panel__checkbox"
            @update:model-value="element.visible = $event === true"
          />
          <UiSlider
            :model-value="element.opacity"
            :min="0"
            :max="1"
            :step="0.1"
            :aria-label="t('wms.opacityOf', { layer: getTitle(element) })"
            :title="`${Math.round(element.opacity * 100)}%`"
            track-class="overlay-panel__opacity-track"
            indicator-class="overlay-panel__opacity-indicator"
            class="overlay-panel__slider"
            @update:model-value="setOpacity(element, $event)"
          />
        </template>
        <template v-else>
          <UiIcon
            name="mdi-layers"
            class="overlay-panel__data-layer-icon tw:text-(--ui-disabled)"
          />
          <span
            class="overlay-panel__data-layer-title"
            :title="getTitle(element)"
          >
            {{ getTitle(element) }}
          </span>
        </template></SortableItem
      ></SortableRoot
    >
  </div>
</template>

<script setup lang="ts">
import { focusRingClasses } from '@/components/ui/button/variants'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiCheckbox from '@/components/ui/field/UiCheckbox.vue'
import UiSlider from '@/components/ui/field/UiSlider.vue'
import { listClasses, listSubheaderClasses } from '@/components/ui/list/classes'
import { computed } from 'vue'
import {
  SortableRoot,
  SortableItem,
  SortableHandle,
} from '@/components/ui/list/sortable'
import type {
  GetCapabilitiesResponse,
  Layer,
} from '@deltares/fews-wms-requests'
import { useI18n } from 'vue-i18n'
import type { Overlay } from '@/services/useOverlays'
const { t } = useI18n()

interface Props {
  layer: Layer | undefined
  capabilities: GetCapabilitiesResponse | undefined
  /** For where the list is one of more in a panel */
  title?: string
}

const props = defineProps<Props>()
// UI displays topmost overlay first, but style.json stores it last
// This mismatch requires bidirectional reversal in both get/set accessors
const overlays = defineModel<Overlay[]>('overlays', {
  required: true,
  get: (overlays) => [...overlays].reverse(),
  set: (overlays) => [...overlays].reverse(),
})

// Grid and external layers can lack IDs or share a display name.
const layerKeys = new WeakMap<Overlay, string>()
let nextKey = 0

function keyOf(layer: Overlay) {
  let key = layerKeys.get(layer)
  if (!key) {
    key = String(++nextKey)
    layerKeys.set(layer, key)
  }
  return key
}
const byKey = computed(
  () => new Map(overlays.value.map((layer) => [keyOf(layer), layer])),
)
const keys = computed(() => Array.from(byKey.value.keys()))
function ordered(order: string[]) {
  return order
    .map((key) => byKey.value.get(key))
    .filter((layer) => layer !== undefined)
}
function commit(order: string[]) {
  const layers = ordered(order)
  if (layers.length === overlays.value.length) overlays.value = layers
}

function setOpacity(overlay: Overlay, value: number | number[]): void {
  overlay.opacity = Array.isArray(value) ? value[0] : value
}

function getTitle(overlay: Overlay): string {
  if (overlay.type === 'gridLayer') {
    return props.layer?.title ?? t('wms.noDataLayer')
  }

  if (overlay.type === 'externalOverLay') {
    return overlay.name ?? overlay.id ?? t('wms.unnamedLayer')
  }

  const foundLayer = props.capabilities?.layers.find(
    (layer) => layer.name === overlay.id,
  )
  return foundLayer?.title ?? overlay.id ?? t('wms.unnamedLayer')
}
</script>

<style scoped>
/* Every row is one line of the same height: handle, visibility, title, opacity */
.overlay-panel__item {
  display: flex;
  align-items: center;
  gap: var(--ui-control-gap);
  height: var(--ui-item-height);
  padding-inline-end: var(--ui-control-px);
  /* Solid, so the dragged copy keeps the map theme's surface outside it */
  background-color: var(--ui-surface-raised);
}

.drag-handle {
  display: inline-flex;
  flex-shrink: 0;
  align-self: stretch;
  align-items: center;
  justify-content: center;
  min-width: var(--ui-item-height);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ui-muted);
  cursor: grab;
}

.overlay-panel__checkbox {
  flex: 1 1 0;
  min-width: 0;
}

.overlay-panel__checkbox :deep(label) {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.overlay-panel__checkbox :deep(div:has(> label)) {
  min-width: 0;
}

.overlay-panel__checkbox > :deep(div) {
  align-items: center;
}

.overlay-panel__slider {
  flex: 0 0 5rem;
}

/*
 * The track shows the opacity scale itself: from see-through (a checkerboard)
 * to the solid layer colour, so the thumb's position reads as how opaque the
 * layer is drawn.
 */
.overlay-panel__slider :deep(.overlay-panel__opacity-track) {
  height: 0.5rem;
  background:
    linear-gradient(to right, transparent, var(--ui-brand)),
    repeating-conic-gradient(var(--ui-border) 0 25%, transparent 0 50%) 0 0 /
      0.5rem 0.5rem;
  box-shadow: inset 0 0 0 1px var(--ui-border);
}

.overlay-panel__slider :deep(.overlay-panel__opacity-indicator) {
  background: transparent;
}

.overlay-panel__item[data-dragging] {
  opacity: 0.5;
  background-image: linear-gradient(var(--ui-active), var(--ui-active));
}

.overlay-panel__item[data-drag-preview] {
  opacity: 1;
  background-image: none;
  box-shadow: var(--ui-shadow);
}

.overlay-panel__data-layer-icon {
  flex-shrink: 0;
}

.overlay-panel__data-layer-title {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: var(--ui-font-size);
  color: var(--ui-disabled);
}
</style>
