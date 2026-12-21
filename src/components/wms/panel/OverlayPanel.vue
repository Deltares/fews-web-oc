<template>
  <div class="overlay-panel">
    <div :class="listSubheaderClasses">{{ t('wms.layers') }}</div>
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
        <div v-if="element.type !== 'gridLayer'" class="overlay-panel__content">
          <UiCheckbox
            :model-value="element.visible"
            :label="getTitle(element)"
            @update:model-value="element.visible = $event === true"
          />
          <UiSlider
            :model-value="element.opacity"
            :min="0"
            :max="1"
            :step="0.1"
            :aria-label="t('wms.opacityOf', { layer: getTitle(element) })"
            class="overlay-panel__slider"
            @update:model-value="setOpacity(element, $event)"
          />
        </div>
        <template v-else>
          <UiIcon
            name="mdi-layers"
            class="overlay-panel__data-layer-icon tw:text-(--ui-disabled)"
          />
          <span class="overlay-panel__data-layer-title">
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
.overlay-panel__item {
  display: flex;
  align-items: flex-start;
  gap: var(--ui-control-gap);
  min-height: var(--ui-item-height);
  padding: 4px var(--ui-control-px) 4px 0;
  /* Solid, so the dragged copy keeps the map theme's surface outside it */
  background-color: var(--ui-surface-raised);
}

.drag-handle {
  flex-shrink: 0;
  min-width: var(--ui-item-height);
  min-height: var(--ui-item-height);
  cursor: grab;
}

.overlay-panel__content {
  display: flex;
  flex: 1 1 0;
  min-width: 0;
  flex-direction: column;
  gap: 4px;
}

.overlay-panel__slider {
  padding-inline-start: calc(var(--ui-icon-size) + var(--ui-control-gap));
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
  margin-block: calc((var(--ui-item-height) - 8px - var(--ui-icon-size)) / 2);
}

.overlay-panel__data-layer-title {
  align-self: center;
  color: var(--ui-disabled);
  text-decoration-style: dashed;
}
</style>
