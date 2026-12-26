<template>
  <mgl-custom-control v-if="choices.length" position="top-right">
    <UiIconButton
      v-if="choices.length === 1"
      icon="mdi-fit-to-page-outline"
      :label="t(`mapExtent.zoomTo_${choices[0]}`)"
      data-testid="zoom-to"
      @click="zoomTo(choices[0])"
    />
    <UiMenu v-else>
      <MenuTrigger>
        <template #render="{ props: triggerProps }">
          <UiIconButton
            v-bind="triggerProps"
            icon="mdi-fit-to-page-outline"
            :label="t('mapExtent.zoomTo')"
            data-testid="zoom-to"
          />
        </template>
      </MenuTrigger>
      <UiMenuContent>
        <UiMenuItem
          v-for="choice in choices"
          :key="choice"
          :value="choice"
          @select="zoomTo(choice)"
        >
          {{ t(`mapExtent.${choice}`) }}
        </UiMenuItem>
      </UiMenuContent>
    </UiMenu>
  </mgl-custom-control>
</template>

<script setup lang="ts">
/** Opens the map where the data is, see useMapExtent, with a way back */
import { MglCustomControl } from '@indoorequal/vue-maplibre-gl'
import { MenuTrigger } from '@ui-sdk/vue/menu'
import type { Location } from '@deltares/fews-pi-requests'
import type { FeatureCollection, Geometry } from 'geojson'
import type { LngLatBounds } from 'maplibre-gl'
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { UiMenu, UiMenuContent, UiMenuItem } from '@/components/ui/menu'
import { getLocationsBox, type ExtentHint } from '@/lib/map/extent'
import { useMapExtent } from '@/services/useMapExtent'

const props = defineProps<{
  viewId?: string
  nodeBox?: LngLatBounds
  layerBox?: LngLatBounds
  isLayerLoading: boolean
  geojson: FeatureCollection<Geometry, Location>
}>()
const emit = defineEmits<{
  /** Why the user may not see the layer */
  hint: [hint?: ExtentHint]
}>()

const { t } = useI18n()

const locationsBox = computed(() => getLocationsBox(props.geojson))
const { choices, hint, zoomTo } = useMapExtent({
  viewId: () => props.viewId,
  nodeBox: () => props.nodeBox,
  layerBox: () => props.layerBox,
  isLayerLoading: () => props.isLayerLoading,
  locationsBox,
})
watch(hint, (value) => emit('hint', value), { immediate: true })

defineExpose({ zoomToLayer: () => zoomTo('layer') })
</script>
