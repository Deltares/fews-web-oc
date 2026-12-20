<template>
  <ControlChip>
    <UiIconButton
      :icon="showLayer ? 'mdi-layers' : 'mdi-layers-off'"
      :label="t('wms.showLayer')"
      :aria-pressed="!!showLayer"
      @click="showLayer = !showLayer"
    />

    <template v-if="showLayer">
      <UiDivider vertical />
      <slot name="chip-prepend" />

      <MapControlPanel :label="t('wms.layerInformation')" :width="320">
        <template #activator="{ props: activatorProps, open }">
          <UiButton
            v-bind="activatorProps"
            :aria-label="t('wms.layerInformation')"
            class="tw:min-w-0 tw:pe-1"
          >
            <span
              class="tw:truncate tw:normal-case"
              :class="{ 'tw:line-through': completelyMissing }"
            >
              {{ title }}
            </span>
            <SelectIcon :active="open" />
          </UiButton>
        </template>
        <InformationPanelRow icon="mdi-layers">
          <span :class="listSubtitleClasses">{{ t('wms.selectLayers') }}</span>
          <span :class="listTitleClasses">{{ layers[0]?.groupTitle }}</span>
        </InformationPanelRow>
        <UiList class="information-panel-list__layers tw:overflow-y-auto">
          <UiListItem
            v-for="layerOption in layers"
            :key="layerOption?.name"
            :title="layerOption?.title"
            :active="layerOption?.name === props.layerName"
            @click="updateLayer(layerOption?.name)"
          >
            <template #prepend>
              <UiIcon
                v-if="layers.length > 1"
                :name="
                  layerOption?.name === props.layerName
                    ? 'mdi-radiobox-marked'
                    : 'mdi-radiobox-blank'
                "
                class="information-panel-list__radio"
              />
            </template>
          </UiListItem>
        </UiList>
        <UiDivider />
        <InformationPanelRow icon="mdi-clock-time-four-outline">
          <span :class="listTitleClasses">
            <span class="tw:text-(--ui-muted)">T0:</span>
            {{ analysisTime }}
          </span>
          <span :class="listSubtitleClasses">{{ formattedTimeRange }}</span>
        </InformationPanelRow>
        <slot></slot>
      </MapControlPanel>

      <slot name="chip-append-inner"></slot>
      <slot name="chip-append" />
    </template>

    <template #extension v-if="showLayer">
      <slot name="extension" />
    </template>
  </ControlChip>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { computed, ref, watch } from 'vue'
import ControlChip from '@/components/wms/ControlChip.vue'
import MapControlPanel from '@/components/map/MapControlPanel.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import { UiList, UiListItem } from '@/components/ui/list'
import {
  listSubtitleClasses,
  listTitleClasses,
} from '@/components/ui/list/classes'
import InformationPanelRow from './InformationPanelRow.vue'
import SelectIcon from '@/components/general/SelectIcon.vue'
import type { Layer } from '@deltares/fews-wms-requests'
import { useI18n } from 'vue-i18n'
import {
  fetchWmsCapabilitiesHeaders,
  getForecastTimeString,
  getValueTimeRangeString,
} from '@/lib/capabilities'

const { t } = useI18n()

interface Props {
  layerName?: string
  groupId?: string
  isLoading: boolean
  currentTime?: Date
  layerCapabilities?: Layer
}

const props = defineProps<Props>()
const showLayer = defineModel<boolean>('showLayer')

interface Emits {
  changeLayer: [string]
}
const emit = defineEmits<Emits>()

const title = computed(() => props.layerCapabilities?.title ?? '')
const completelyMissing = computed(
  () => props.layerCapabilities?.completelyMissing ?? false,
)
const analysisTime = computed(() =>
  getForecastTimeString(props.layerCapabilities),
)
const formattedTimeRange = computed(() =>
  getValueTimeRangeString(props.layerCapabilities),
)

const capabilities = await fetchWmsCapabilitiesHeaders()
const layers = computed(() =>
  props.groupId
    ? capabilities.layers.filter((layer) => layer.groupName === props.groupId)
    : [capabilities.layers.find((layer) => layer.name === props.layerName)],
)
const selectedLayer = ref(props.layerName)
watch(
  () => props.layerName,
  (newName) => {
    selectedLayer.value = newName
  },
)
watch(
  selectedLayer,
  (newLayer) => {
    emit('changeLayer', newLayer ?? '')
  },
  { immediate: true },
)

function updateLayer(newLayerName?: string) {
  selectedLayer.value = newLayerName
}
</script>

<style scoped>
.information-panel-list__layers {
  max-height: 220px;
}

/* Indented under the icon of the row above */
.information-panel-list__radio {
  flex-shrink: 0;
  margin-inline-start: calc(var(--ui-icon-size) + var(--ui-control-gap));
}
</style>
