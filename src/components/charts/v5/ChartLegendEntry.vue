<template>
  <span
    v-if="measured"
    :class="buttonClasses('tonal', { size: 'sm' })"
    :data-legend-entry="item.id"
  >
    <ChartLegendEntryContent v-bind="content" />
  </span>
  <UiTooltip v-else :disabled="!item.runText && !isShortened">
    <template #activator="{ props: trigger }">
      <UiToolbarButton
        v-bind="trigger"
        class="tw:min-w-0! tw:data-disabled:opacity-100! tw:[&>span]:min-w-0"
        :class="overlay ? 'tw:max-w-full tw:shrink!' : 'tw:shrink-0!'"
        size="sm"
        :variant="overlay || item.hidden ? 'text' : 'tonal'"
        :disabled="!item.interactive"
        :aria-pressed="!item.hidden"
        :aria-label="label"
        :style="maxWidth ? { maxWidth: `${maxWidth}px` } : undefined"
        :data-legend-entry="item.id"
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
import { splitName, type LegendItem } from '@/lib/charts/v5/legend'
import type { LegendValue, ValueRoom } from '@/lib/charts/v5/legendValues'
import ChartLegendEntryContent from './ChartLegendEntryContent.vue'
import { useLegendActions } from './useLegendActions'
import { useLegendValueText } from '@/lib/charts/v5/useLegendValueText'

const props = defineProps<{
  item: LegendItem
  value?: LegendValue
  /** What is shown of the value, when that is not only its text and unit */
  valueText?: string
  /** The unit after the value, when the title does not have it */
  unit?: string
  /** What there is room for of the unit */
  shortUnit?: string
  /** The room to keep for the value; without it no value is shown */
  room?: ValueRoom
  overlay?: boolean
  measured?: boolean
  /** In pixels, for a name that is longer than a row */
  maxWidth?: number
  /** The start of the name that fits in that width */
  shortened?: string
  /** The end of the name does not fit in it, see ChartLegendEntryContent */
  isCutAtEnd?: boolean
}>()

const emit = defineEmits<{ toggle: []; isolate: [] }>()

const { onClick, onKeydown } = useLegendActions(
  () => emit('toggle'),
  () => emit('isolate'),
)

const getValueText = useLegendValueText()

const isShortened = computed(
  () =>
    props.item.shortName !== props.item.name ||
    !!props.maxWidth ||
    // On the plot the names are cut off by the width of the list
    (props.overlay && props.item.name.length > 24),
)
/**
 * The full name, as a screen reader does not come past the title. What is
 * shown is one piece of it, so that it can be spoken to click it.
 */
const label = computed(() => {
  const { name, shortName } = props.item
  const shown = props.shortened
    ? `${props.shortened} ${splitName(shortName).end}`.trim()
    : shortName
  const value =
    props.room && props.value ? ` ${getValueText(props.value, props.unit)}` : ''
  return name.endsWith(shown) ? `${name}${value}` : `${shown}${value}, ${name}`
})
const content = computed(() => ({
  item: props.item,
  value: props.value,
  valueText: props.valueText,
  unit: props.shortUnit ?? props.unit,
  room: props.room,
  shortened: props.shortened,
  isCutAtEnd: props.isCutAtEnd,
}))
</script>
