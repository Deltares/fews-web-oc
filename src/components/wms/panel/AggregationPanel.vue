<template>
  <InformationPanelRow icon="mdi-clock-end">
    <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-(--ui-control-gap)">
      <UiSwitch v-model="active" :label="t('wms.accumulation')" />
      <UiToggleGroup
        v-if="active"
        v-model="toggleValue"
        mandatory
        size="sm"
        class="tw:flex-wrap"
        :aria-label="t('wms.accumulation')"
      >
        <UiTooltip v-for="item in items" :key="item.id" side="top">
          <template #activator="{ props: tooltipProps }">
            <UiToggle
              v-bind="tooltipProps"
              :value="item.id"
              :icon="item.icon"
              :label="item.id"
            >
              <template v-if="item.shortLabel" #default>
                {{ item.shortLabel }}
              </template>
            </UiToggle>
          </template>
          <strong>{{ item.type }} {{ item.id }}</strong>
          <div>{{ toDateRangeString(item.startDate, item.endDate) }}</div>
        </UiTooltip>
      </UiToggleGroup>
    </div>
    <span v-if="active" :class="listSubtitleClasses" class="tw:pt-1">
      {{
        toDateRangeString(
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
import UiToggle from '@/components/ui/button/UiToggle.vue'
import UiToggleGroup from '@/components/ui/button/UiToggleGroup.vue'
import UiSwitch from '@/components/ui/field/UiSwitch.vue'
import { listSubtitleClasses } from '@/components/ui/list/classes'
import { UiTooltip } from '@/components/ui/tooltip'
import type { AggregationItem } from '@/lib/aggregation'
import { toDateRangeString } from '@/lib/date'
import InformationPanelRow from './InformationPanelRow.vue'

interface Props {
  items: AggregationItem[]
}
const { items } = defineProps<Props>()

const modelValue = defineModel<string | null>('modelValue', { required: true })
const active = defineModel<boolean>('active', { required: true })

const { t } = useI18n()

// Mandatory: one aggregation is always selected
const toggleValue = computed({
  get: () => modelValue.value,
  set: (value: string | string[] | null) => {
    if (typeof value === 'string') modelValue.value = value
  },
})

const selectedAggregation = computed(() => {
  return items.find((item) => item.id === modelValue.value)
})
</script>
