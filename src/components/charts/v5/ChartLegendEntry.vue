<template>
  <span
    v-if="measured"
    :class="buttonClasses('tonal', { size: 'sm' })"
    data-legend-entry
  >
    <ChartLegendEntryContent v-bind="content" />
  </span>
  <UiTooltip v-else :disabled="!item.runText && !isShortened">
    <template #activator="{ props: trigger }">
      <UiToolbarButton
        v-bind="trigger"
        class="tw:max-w-full tw:min-w-0! tw:shrink! tw:data-disabled:opacity-100! tw:[&>span]:min-w-0"
        size="sm"
        :variant="overlay || item.hidden ? 'text' : 'tonal'"
        :disabled="!item.interactive"
        :aria-pressed="!item.hidden"
        :style="maxWidth ? { maxWidth } : undefined"
        data-legend-entry
        @click="onClick"
        @keydown="onKeydown"
      >
        <ChartLegendEntryContent v-bind="content" />
      </UiToolbarButton>
    </template>
    <div v-if="isShortened">{{ item.name }}</div>
    <div v-if="item.runText">{{ item.runText }}</div>
  </UiTooltip>
</template>

<script setup lang="ts">
/** One series in the legend, or only its size when it is `measured` */
import { computed } from 'vue'
import { UiToolbarButton } from '@/components/ui/toolbar'
import { UiTooltip } from '@/components/ui/tooltip'
import { buttonClasses } from '@/components/ui/button/variants'
import type { LegendItem } from '@/lib/charts/v5/legend'
import type { LegendValue } from '@/lib/charts/v5/legendValues'
import ChartLegendEntryContent from './ChartLegendEntryContent.vue'
import { useLegendActions } from './useLegendActions'

const props = defineProps<{
  item: LegendItem
  value?: LegendValue
  /** The unit after the value, when the title does not have it */
  unit?: string
  /** The characters to keep for the value; without it no value is shown */
  valueLength?: number
  overlay?: boolean
  measured?: boolean
  /** Narrower than the row, to leave room for a button */
  maxWidth?: string
}>()

const emit = defineEmits<{ toggle: []; isolate: [] }>()

const { onClick, onKeydown } = useLegendActions(
  () => emit('toggle'),
  () => emit('isolate'),
)

const isShortened = computed(
  () => props.item.shortName !== props.item.name || props.item.name.length > 24,
)
const content = computed(() => ({
  item: props.item,
  value: props.value,
  unit: props.unit,
  valueLength: props.valueLength,
}))
</script>
