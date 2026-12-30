<template>
  <mgl-map
    ref="map"
    :interactive="true"
    :trackResize="true"
    :drag-pan="true"
    :scroll-zoom="true"
    :transform-request="transformRequest"
    :mapStyle="initialStyle"
    :doubleClickZoom="false"
    :pitchWithRotate="false"
    :dragRotate="false"
    :touchPitch="false"
    :attributionControl="false"
    :bounds="bounds"
    :fadeDuration="100"
    :renderWorldCopies="true"
    :min-zoom="minZoom"
    @map:resize="updateMinZoom"
  >
    <SyncMap />
    <MaintainLayerOrder />
    <MapTheme />
    <!-- Fade duration is set to 100ms instead of 0ms to avoid flickering -->
    <MapCredits v-if="showAttribution" />
    <mgl-navigation-control
      v-if="showNavigation && showNavigationSetting"
      position="top-right"
    />
    <mgl-geolocate-control
      v-if="showGeolocation && showGeolocationSetting"
      position="top-right"
    />
    <mgl-custom-control class="" position="bottom-right">
      <CoordinatesDisplay />
    </mgl-custom-control>
    <mgl-scale-control v-if="showScale" position="bottom-right" />
    <NetCdfDownloadControl
      v-if="layerName"
      :layer-name="layerName"
      :layer-capabilities="layerCapabilities"
    />
    <slot></slot>
  </mgl-map>
</template>

<script setup lang="ts">
import SyncMap from '@/components/map/SyncMap.vue'
import MaintainLayerOrder from '@/components/map/MaintainLayerOrder.vue'
import NetCdfDownloadControl from '@/components/map/NetCdfDownloadControl.vue'
import {
  MglGeolocateControl,
  MglMap,
  MglNavigationControl,
  MglScaleControl,
  MglCustomControl,
} from '@indoorequal/vue-maplibre-gl'
import type {
  ResourceType,
  RequestParameters,
  LngLatBounds,
  Map,
} from 'maplibre-gl'
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useUserSettingsStore } from '@/stores/userSettings'
import { transformStyle } from '@/lib/map'
import { noteFewsRequest } from '@/lib/requests/fewsRequests'
import { getRequestHeaders } from '@/lib/requests/transformRequest'
import { useCooperativeGestures } from '@/services/useCooperativeGestures'
import { useLayerOrder } from '@/services/useLayerOrder'
import CoordinatesDisplay from '@/components/map/CoordinatesDisplay.vue'
import MapCredits from '@/components/map/MapCredits.vue'
import MapTheme from '@/components/map/MapTheme.vue'

interface Props {
  bounds?: LngLatBounds
  // Not named style, which Vue treats as the CSS style attribute, e.g. when
  // merging fallthrough attributes.
  mapStyle: string
  showGeolocation?: boolean
  showNavigation?: boolean
  showScale?: boolean
  /** Off when the credits are shown outside the map */
  showAttribution?: boolean
  /**
   * The map is in a page that scrolls: one finger or the wheel scrolls it, and
   * two fingers, or the wheel with Ctrl or ⌘, move and zoom the map
   */
  inScrollingPage?: boolean
  layerName?: string
  layerCapabilities?: {
    firstValueTime?: string | null
    lastValueTime?: string | null
  }
}

const props = withDefaults(defineProps<Props>(), {
  showGeolocation: true,
  showNavigation: true,
  showScale: true,
  showAttribution: true,
})

const mapRef = useTemplateRef('map')
const userSettings = useUserSettingsStore()

const minZoom = ref(0)

const initialStyle = props.mapStyle

onMounted(() => {
  updateMinZoom()
})

const { t } = useI18n()
/** MapLibre takes ⌘ there, and Ctrl elsewhere */
const isApple = navigator.userAgent.includes('Mac')
useCooperativeGestures(
  // @ts-expect-error map is not exposed in the types
  () => mapRef.value?.map as Map | undefined,
  () => props.inScrollingPage,
  () => ({
    touch: t('dashboard.mapGestures.touch'),
    wheel: t(
      isApple
        ? 'dashboard.mapGestures.wheelMac'
        : 'dashboard.mapGestures.wheel',
    ),
  }),
)

const { getBeforeId } = useLayerOrder()

watch(
  () => props.mapStyle,
  (newBaseStyle) => {
    if (!newBaseStyle) return

    // @ts-expect-error map is not exposed in the types
    const map: Map | undefined = mapRef.value?.map
    map?.setStyle(newBaseStyle, {
      transformStyle: (prev, next) => transformStyle(prev, next, getBeforeId),
    })
  },
)

const showGeolocationSetting = computed(
  () => userSettings.get('ui.map.geolocationControl')?.value ?? false,
)
const showNavigationSetting = computed(
  () => userSettings.get('ui.map.navigationControl')?.value ?? false,
)

function updateMinZoom() {
  // @ts-expect-error map is not exposed in the types
  const map: Map | undefined = mapRef.value?.map
  if (!map) return

  // Set minZoom based on the world width, with a base zoom level of 0 at a width of 512 pixels
  const worldSizeAtZoom0 = 512 // default tile size
  const worldWidth = map.getContainer().clientWidth
  // Add a small epsilon to ensure that the latitudinal extent is smaller than 360.0 degrees
  // Otherwise we trigger the > 360.0 condition in WMSStreamlineLayer (@deltares/wms-streamline-layer).
  const computedMinZoom =
    Math.log2(worldWidth / worldSizeAtZoom0) + 100 * Number.EPSILON
  // MapLibre does not allow zoom levels below -2.
  minZoom.value = Math.max(-2, computedMinZoom)
}

async function transformRequest(
  url: string,
  resourceType?: ResourceType,
): Promise<RequestParameters> {
  if (resourceType === 'Image' && url.includes('GetMap')) {
    const requestAuthHeaders = await getRequestHeaders()
    noteFewsRequest(url)
    return {
      url,
      headers: requestAuthHeaders,
    }
  }
  return {
    url,
  }
}
</script>

<style>
.maplibregl-ctrl-bottom-right {
  display: flex;
}
</style>
