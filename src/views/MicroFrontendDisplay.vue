<template>
  <TimeSeriesSplit :open="!!locationIds" :expanded="mobile">
    <div class="child-container">
      <div
        class="tw:w-full tw:flex tw:flex-1 tw:overflow-x-auto tw:overflow-y-auto"
      >
        <div
          v-if="microFrontEndError"
          class="tw:flex tw:h-full tw:justify-center tw:items-center"
        >
          <UiAlert type="error" variant="tonal" class="microfrontend-error">
            {{ microFrontEndError }}
          </UiAlert>
        </div>
        <component
          v-else-if="loaded"
          :is="PluginComponent"
          :locationIds="locationIds"
          :selectedDate="selectedDateOfSlider"
          :topologyNode="topologyNode"
          @navigate="onNavigate"
        />
      </div>
      <DateTimeSlider
        class="tw:w-full"
        v-if="combinedDates.length > 0"
        v-model:selectedDate="selectedDateOfSlider"
        :dates="combinedDates"
      />
    </div>
    <template #time-series>
      <div v-if="locationIds" class="child-container">
        <SpatialTimeSeriesDisplay
          :current-time="selectedDateOfSlider"
          :settings="settings"
          :locationIds="locationIds"
          :topologyNode="topologyNode"
        >
          <template #toolbar-append>
            <UiButton
              size="sm"
              prepend-icon="mdi-close"
              aria-label="Close"
              @click="closeTimeSeriesDisplay"
            />
          </template>
        </SpatialTimeSeriesDisplay>
      </div>
    </template>
  </TimeSeriesSplit>
</template>

<script setup lang="ts">
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import UiButton from '@/components/ui/button/UiButton.vue'

import { defineAsyncComponent, ref, shallowRef, watchEffect } from 'vue'
import TimeSeriesSplit from '@/components/timeseries/TimeSeriesSplit.vue'
import DateTimeSlider from '@/components/general/DateTimeSlider.vue'
import type { NavigateRoute } from '@/lib/router'
import { type TopologyNode } from '@deltares/fews-pi-requests'
import { createDateRegistry } from '@deltares/fews-web-oc-composables'
import { provideSelectedDate } from '@/services/useSelectedDate'

import {
  type ComponentSettings,
  getDefaultSettings,
} from '@/lib/topology/componentSettings'
import { useBreakpoints } from '@/services/useBreakpoints'
import { useMicroFrontEnd } from '@/composables/useMicroFrontEnd'

const SpatialTimeSeriesDisplay = defineAsyncComponent(
  () => import('@/components/spatialdisplay/SpatialTimeSeriesDisplay.vue'),
)

interface Props {
  locationIds?: string
  topologyNode?: TopologyNode
  settings?: ComponentSettings
}

interface Emits {
  navigate: [to: NavigateRoute]
}

const {
  locationIds,
  topologyNode,
  settings = getDefaultSettings(),
} = defineProps<Props>()

const emit = defineEmits<Emits>()

const { mobile } = useBreakpoints()

const loaded = ref(false)
const PluginComponent = shallowRef<any>(null)
const microFrontEndError = ref<string | null>(null)

const { loadWebOCRemote, isSupported, unsupportedMicroFrontendMessage } =
  useMicroFrontEnd()

watchEffect(async () => {
  loaded.value = false
  microFrontEndError.value = null

  if (!isSupported) {
    PluginComponent.value = null
    microFrontEndError.value = unsupportedMicroFrontendMessage
    loaded.value = true
    return
  }

  const microFrontEndId = topologyNode?.microFrontEnds?.map((mf) => mf.id)[0]
  if (!microFrontEndId) {
    PluginComponent.value = null
    loaded.value = true
    return
  }

  try {
    PluginComponent.value = await loadWebOCRemote(microFrontEndId)
  } catch (error) {
    PluginComponent.value = null
    microFrontEndError.value =
      error instanceof Error
        ? error.message
        : `Failed to load Micro Frontend '${microFrontEndId}'.`
  }

  loaded.value = true
})

const selectedDateOfSlider = ref<Date>()
provideSelectedDate(selectedDateOfSlider)
const { combinedDates } = createDateRegistry()

function onNavigate(event: any) {
  emit('navigate', event)
}

function closeTimeSeriesDisplay(): void {
  emit('navigate', { name: 'MicroFrontendDisplay' })
}
</script>

<style scoped>
.child-container {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
}

.microfrontend-error {
  flex: 0 0 auto;
  width: auto;
  max-width: min(640px, 100%);
}
</style>
