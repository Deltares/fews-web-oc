<template>
  <InformationPanelRow icon="mdi-clock-end">
    <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-(--ui-control-gap)">
      <UiSwitch v-model="active" :label="t('wms.accumulation')" />
      <UiSegmentedControl
        v-if="active"
        v-model="modelValue"
        :items="segments"
        :label="t('wms.accumulation')"
        class="tw:flex-wrap tw:[--ui-control-px-sm:0.375rem]"
      >
        <template #item="{ item: { aggregation } }">
          <UiTooltip side="top">
            <template #activator="{ props: tooltipProps }">
              <span v-bind="tooltipProps">
                <template v-if="aggregation.shortLabel || !aggregation.icon">
                  {{ aggregation.shortLabel || aggregation.id }}
                </template>
                <template v-else>
                  <UiIcon :name="aggregation.icon" size="sm" />
                  <span class="tw:sr-only">{{ aggregation.id }}</span>
                </template>
              </span>
            </template>
            <strong>{{ aggregation.type }} {{ aggregation.id }}</strong>
            <div>
              {{
                toZonedDateRangeString(
                  aggregation.startDate,
                  aggregation.endDate,
                )
              }}
            </div>
          </UiTooltip>
        </template>
      </UiSegmentedControl>
    </div>
    <span v-if="active" :class="listSubtitleClasses" class="tw:pt-1">
      {{
        toZonedDateRangeString(
          selectedAggregation?.startDate,
          selectedAggregation?.endDate,
        )
      }}
    </span>
  </InformationPanelRow>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { UiSegmentedControl } from '@/components/ui/segmented'
import UiSwitch from '@/components/ui/field/UiSwitch.vue'
import { listSubtitleClasses } from '@/components/ui/list/classes'
import { UiTooltip } from '@/components/ui/tooltip'
import type { AggregationItem } from '@/lib/aggregation'
import { toZonedDateRangeString } from '@/lib/date'
import InformationPanelRow from './InformationPanelRow.vue'

interface Props {
  items: AggregationItem[]
}
const { items } = defineProps<Props>()

const modelValue = defineModel<string | null>('modelValue', { required: true })
const active = defineModel<boolean>('active', { required: true })

const { t } = useI18n()

const segments = computed(() =>
  items.map((aggregation) => ({
    value: aggregation.id,
    label: aggregation.id,
    aggregation,
  })),
)

const selectedAggregation = computed(() => {
  return items.find((item) => item.id === modelValue.value)
})
</script>
