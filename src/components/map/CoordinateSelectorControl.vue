<template>
  <ControlChip
    :aria-label="t('wms.coordinateControl')"
    class="tw:ps-(--ui-control-px)"
  >
    <UiIcon name="mdi-map-marker" class="tw:me-(--ui-control-gap)" />
    <output
      :aria-label="t('wms.selectedCoordinates')"
      class="tw:text-(--ui-muted)"
    >
      <span class="coordinate-selector__value tw:me-1">
        {{ coordinateStringParts[0] }}
      </span>
      <span class="coordinate-selector__value">
        {{ coordinateStringParts[1] }}
      </span>
    </output>
    <UiIconButton
      icon="mdi-close"
      :label="t('common.close')"
      :disabled="coordinate === null"
      class="tw:ms-(--ui-control-gap)"
      @click="onFinish"
    />
  </ControlChip>
</template>

<script setup lang="ts">
import { coordinateToStringParts } from '@/lib/workflows'
import type { LngLat } from 'maplibre-gl'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import ControlChip from '@/components/wms/ControlChip.vue'

const coordinate = defineModel<LngLat | null>('coordinate', {
  default: null,
})
const isActive = defineModel<boolean>('active', { default: false })

const { t } = useI18n()

const coordinateStringParts = computed(() =>
  coordinateToStringParts(coordinate.value),
)

function onFinish(): void {
  isActive.value = false
}
</script>

<style scoped>
.coordinate-selector__value {
  display: inline-block;
  min-width: calc(4ch + 2em);
  text-align: right;
}
</style>
