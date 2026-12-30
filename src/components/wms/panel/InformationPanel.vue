<template>
  <ControlChip>
    <UiIconButton
      v-if="!phone"
      :icon="showLayer ? 'mdi-layers' : 'mdi-layers-off'"
      :label="t('wms.showLayer')"
      :aria-pressed="!!showLayer"
      @click="showLayer = !showLayer"
    />

    <template v-if="showLayer || phone">
      <UiDivider v-if="!phone" vertical />
      <slot name="chip-prepend" />

      <MapControlPanel
        v-model:open="isOpen"
        :label="t('wms.layerInformation')"
        :width="320"
        :initial-focus="focusSelector ? findFocus : undefined"
      >
        <template #activator="{ props: activatorProps, open }">
          <UiButton
            v-bind="activatorProps"
            :aria-label="phone ? undefined : t('wms.layerInformation')"
            class="tw:min-w-0 tw:pe-1"
            :class="{ 'information-panel__phone-button': phone }"
          >
            <!-- On a phone the name is what it says, with the parts in full -->
            <span v-if="phone" class="tw:sr-only">
              {{ `${t('wms.layerInformation')}: ` }}
            </span>
            <template v-if="phone && !showLayer">
              <UiIcon name="mdi-layers-off" />
              <span class="tw:sr-only">{{ `${t('wms.layerOff')}, ` }}</span>
            </template>
            <span
              class="information-panel__title"
              :class="{ 'information-panel__title--phone': phone }"
            >
              <span
                class="tw:truncate tw:normal-case"
                :class="{ 'tw:line-through': completelyMissing }"
                data-map-bar-title
              >
                {{ title }}
              </span>
            </span>
            <span
              v-for="part in shownSummary"
              :key="part.id"
              class="information-panel__part tw:normal-case tw:tabular-nums"
              :data-part="part.id"
            >
              <UiIcon v-if="part.icon" :name="part.icon" size="sm" />
              <span v-else aria-hidden="true">{{ part.text }}</span>
              <span class="tw:sr-only">{{ `, ${part.label}` }}</span>
            </span>
            <SelectIcon :active="open" />
          </UiButton>
        </template>
        <div v-if="phone" class="information-panel__phone-row">
          <UiSwitch
            :model-value="!!showLayer"
            :label="t('wms.showLayer')"
            @update:model-value="showLayer = $event === true"
          />
          <slot name="chip-append-inner"></slot>
        </div>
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
        <div ref="settings" class="tw:contents"><slot></slot></div>
      </MapControlPanel>

      <template v-if="showLayer">
        <slot v-if="!phone" name="chip-append-inner"></slot>
        <slot name="chip-append" />
      </template>
    </template>
  </ControlChip>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { computed, ref, useTemplateRef, watch } from 'vue'
import ControlChip from '@/components/wms/ControlChip.vue'
import MapControlPanel from '@/components/map/MapControlPanel.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import { UiSwitch } from '@/components/ui/field'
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
import type { LayerSummaryPart } from '@/lib/map/layerSummary'

const { t } = useI18n()

interface Props {
  layerName?: string
  groupId?: string
  isLoading: boolean
  currentTime?: Date
  layerCapabilities?: Layer
  /** One button, with what else is on the bar of a desktop in its sheet */
  phone?: boolean
  /** What that button says after the name of the layer */
  summary?: LayerSummaryPart[]
}

const props = defineProps<Props>()
const showLayer = defineModel<boolean>('showLayer')

interface Emits {
  changeLayer: [string]
}
const emit = defineEmits<Emits>()

const isOpen = ref(false)
const settings = useTemplateRef<HTMLElement>('settings')
const focusSelector = ref<string>()
watch(isOpen, (open) => {
  if (!open) focusSelector.value = undefined
})

function findFocus(): HTMLElement | null {
  return settings.value?.querySelector(focusSelector.value ?? '') ?? null
}

defineExpose({
  open: () => (isOpen.value = true),
  /** Opens the panel, with the focus on what the selector finds in its slot */
  openAt: (selector: string) => {
    focusSelector.value = selector
    isOpen.value = true
  },
  close: () => (isOpen.value = false),
})

const title = computed(() => props.layerCapabilities?.title ?? '')
const completelyMissing = computed(
  () => props.layerCapabilities?.completelyMissing ?? false,
)
const shownSummary = computed(() =>
  props.phone && showLayer.value ? (props.summary ?? []) : [],
)
const analysisTime = computed(() =>
  getForecastTimeString(props.layerCapabilities, t),
)
const formattedTimeRange = computed(() =>
  getValueTimeRangeString(props.layerCapabilities, t),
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
/* The name is shortened first, and what comes after it stays in view */
.information-panel__phone-button {
  flex-shrink: 1;
  padding-inline-start: 10px;
}

/* The button has its content in an element of its own */
.information-panel__phone-button > :deep(span) {
  gap: 0;
  min-width: 0;
}

/* Room for the name on the narrowest phones */
@media (width < 350px) {
  .information-panel__phone-button :deep(.select-icon) {
    display: none;
  }
}

/* A grid, so that the bar knows how narrow the name can become */
.information-panel__title {
  display: grid;
  grid-template-columns: minmax(0, max-content);
  min-width: 0;
}

.information-panel__title--phone {
  grid-template-columns: minmax(var(--least-title, 2em), max-content);
  line-height: 1.4;
}

.information-panel__part {
  display: inline-flex;
  flex: none;
  align-items: center;
  white-space: nowrap;
}

.information-panel__part::before {
  content: '·' / '';
  margin-inline: 0.3em;
}

.information-panel__phone-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: var(--ui-item-height);
  padding-inline: var(--ui-control-px);
}

.information-panel-list__layers {
  max-height: 220px;
}

/* Indented under the icon of the row above */
.information-panel-list__radio {
  flex-shrink: 0;
  margin-inline-start: calc(var(--ui-icon-size) + var(--ui-control-gap));
}
</style>
