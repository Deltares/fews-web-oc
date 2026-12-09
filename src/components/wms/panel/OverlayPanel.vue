<template>
  <v-list density="compact">
    <v-list-item-subtitle class="ps-3 pb-1">
      {{ t('wms.layers') }}
    </v-list-item-subtitle>
    <draggable
      v-model="overlays"
      item-key="id"
      class="list-group"
      ghost-class="overlay-panel__ghost"
    >
      <template #item="{ element }">
        <v-list-item
          v-if="
            element.type === 'overLay' || element.type === 'externalOverLay'
          "
          density="compact"
        >
          <template #prepend>
            <v-list-item-action start>
              <UiIcon
                name="mdi-drag-vertical"
                size="1.25em"
                class="drag-handle"
              />
            </v-list-item-action>
            <v-list-item-action start>
              <v-checkbox-btn v-model="element.visible" />
            </v-list-item-action>
          </template>
          <v-list-item-title>{{ getTitle(element) }}</v-list-item-title>
          <v-list-item-subtitle>
            <v-slider
              v-model="element.opacity"
              :min="0"
              :max="1"
              :step="0.1"
              density="compact"
              :track-fill-color="`rgba(0, 0, 0, ${element.opacity})`"
              hide-details
              thumb-size="12"
              height="12"
              class="overlay-panel__gradient-slider"
            />
          </v-list-item-subtitle>
        </v-list-item>
        <v-list-item v-else-if="element.type === 'gridLayer'" density="compact">
          <template #prepend>
            <v-list-item-action start>
              <UiIcon
                name="mdi-drag-vertical"
                size="1.25em"
                class="drag-handle"
              />
            </v-list-item-action>
            <v-list-item-action
              class="overlay-panel__data-layer-icon text-disabled"
            >
              <UiIcon name="mdi-layers" size="1.5em" />
            </v-list-item-action>
          </template>
          <v-list-item-title
            class="overlay-panel__data-layer-title text-disabled"
            disabled
            >{{ getTitle(element) }}</v-list-item-title
          >
        </v-list-item>
      </template>
    </draggable>
  </v-list>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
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
.overlay-panel__ghost {
  opacity: 0.5;
  background: #c8ebfb;
}

:deep(.v-slider.v-input--horizontal > .v-input__control) {
  height: 12px !important;
  min-height: 12px !important;
}

.overlay-panel__gradient-slider :deep(.v-slider-track__background) {
  background: linear-gradient(
    to right,
    rgba(var(--v-theme-on-surface), 0) 0%,
    rgba(var(--v-theme-on-surface), 1) 100%
  ) !important;
}

.overlay-panel__gradient-slider :deep(.v-slider-track__fill) {
  opacity: 0 !important;
}

.overlay-panel__data-layer-icon {
  width: 28px;
  justify-content: center;
}

.overlay-panel__data-layer-title {
  text-decoration-style: dashed;
}
</style>
