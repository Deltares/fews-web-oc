<template>
  <div class="overlay-panel">
    <div :class="listSubheaderClasses">{{ t('wms.layers') }}</div>
    <draggable
      v-model="overlays"
      item-key="id"
      tag="ul"
      :class="listClasses"
      ghost-class="overlay-panel__ghost"
      handle=".drag-handle"
    >
      <template #item="{ element }">
        <li
          v-if="
            element.type === 'overLay' || element.type === 'externalOverLay'
          "
          class="overlay-panel__item"
        >
          <UiIcon
            name="mdi-drag-vertical"
            class="drag-handle"
            data-drawer-no-drag
          />
          <div class="overlay-panel__content">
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
        </li>
        <li
          v-else-if="element.type === 'gridLayer'"
          class="overlay-panel__item"
        >
          <UiIcon
            name="mdi-drag-vertical"
            class="drag-handle"
            data-drawer-no-drag
          />
          <UiIcon
            name="mdi-layers"
            class="overlay-panel__data-layer-icon tw:text-(--ui-disabled)"
          />
          <span class="overlay-panel__data-layer-title">
            {{ getTitle(element) }}
          </span>
        </li>
      </template>
    </draggable>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiCheckbox from '@/components/ui/field/UiCheckbox.vue'
import UiSlider from '@/components/ui/field/UiSlider.vue'
import { listClasses, listSubheaderClasses } from '@/components/ui/list/classes'
import draggable from 'vuedraggable'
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
  get: (overlays) => [...overlays].reverse(),
  set: (overlays) => [...overlays].reverse(),
})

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
}

.drag-handle {
  flex-shrink: 0;
  margin-block: calc((var(--ui-item-height) - 8px - var(--ui-icon-size)) / 2);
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

.overlay-panel__ghost {
  opacity: 0.5;
  background: var(--ui-active);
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
