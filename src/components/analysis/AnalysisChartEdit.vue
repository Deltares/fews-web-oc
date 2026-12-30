<template>
  <UiDialog v-model:open="editing" max-width="900px">
    <template #title>
      <EditableTitle
        :model-value="chart.title"
        @update:model-value="updateTitle"
      />
    </template>
    <div
      class="tw:flex tw:flex-wrap tw:items-end tw:gap-2 tw:py-1"
      v-for="(item, index) in chart.subplot.items"
      :key="'id' in item && typeof item.id === 'string' ? item.id : index"
    >
      <UiPopover :label="t('analysis.lineColor')">
        <template #activator="{ props }">
          <UiIconButton
            v-bind="props"
            icon="mdi-chart-timeline-variant"
            :label="t('analysis.lineColor')"
            :style="{ color: item.color }"
          />
        </template>
        <UiColorPicker
          class="tw:w-56"
          :label="t('analysis.lineColor')"
          :model-value="item.color"
          @update:model-value="updateItem(index, { color: $event })"
        />
      </UiPopover>
      <UiPopover :label="t('analysis.markerStyle')">
        <template #activator="{ props }">
          <UiIconButton
            v-bind="props"
            :label="t('analysis.markerStyle')"
            :icon="getIconForMarkerStyle(item.markerStyle ?? 'none')"
          />
        </template>
        <template #default="{ close }">
          <div class="tw:grid tw:grid-cols-3">
            <UiIconButton
              v-for="style in markerStyles"
              :key="style.value"
              :label="
                t(
                  `analysis.markerStyles.${style.value === '+' ? 'plus' : style.value}`,
                )
              "
              :icon="style.icon"
              :active="(item.markerStyle ?? 'none') === style.value"
              :aria-pressed="(item.markerStyle ?? 'none') === style.value"
              @click="
                (updateItem(index, { markerStyle: style.value }), close())
              "
            />
          </div>
        </template>
      </UiPopover>
      <AnalysisLineStyleEdit
        :item="item"
        @update:item="updateItem(index, $event)"
      />
      <UiNumberField
        :model-value="item.lineWidth"
        @update:model-value="
          updateItem(index, { lineWidth: $event ?? undefined })
        "
        :min="0.1"
        :max="10"
        class="tw:w-32"
        :step="0.1"
        :label="t('analysis.width')"
      />
      <div class="tw:flex tw:min-h-(--ui-control-height) tw:items-center">
        <EditableTitle
          v-if="item.legend !== undefined"
          :model-value="item.legend"
          @update:model-value="updateItem(index, { legend: $event })"
        />
      </div>
    </div>
  </UiDialog>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiPopover from '@/components/ui/popover/UiPopover.vue'
import UiNumberField from '@/components/ui/field/UiNumberField.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiDialog from '@/components/ui/dialog/UiDialog.vue'
import UiColorPicker from '@/components/ui/field/UiColorPicker.vue'
import EditableTitle from '@/components/general/EditableTitle.vue'
import AnalysisLineStyleEdit from './AnalysisLineStyleEdit.vue'
import { markerStyles } from '@/lib/charts/styles'
import type { PlotChart } from '@/lib/analysis'
import type { TimeSeriesDisplaySubplotItem } from '@deltares/fews-pi-requests'

interface Props {
  chart: PlotChart
}

const props = defineProps<Props>()
const { t } = useI18n()

const emit = defineEmits<{
  'update:chart': [chart: PlotChart]
}>()

const editing = defineModel<boolean>({
  required: true,
})

function getIconForMarkerStyle(style: string) {
  return markerStyles.find((s) => s.value === style)?.icon ?? ''
}

function updateTitle(title: string) {
  emit('update:chart', { ...props.chart, title })
}

function updateItem(
  index: number,
  updatedFields: Partial<TimeSeriesDisplaySubplotItem>,
) {
  const items = props.chart.subplot.items.map((item, itemIndex) =>
    itemIndex === index ? { ...item, ...updatedFields } : item,
  )
  emit('update:chart', {
    ...props.chart,
    subplot: { ...props.chart.subplot, items },
  } as PlotChart)
}
</script>
