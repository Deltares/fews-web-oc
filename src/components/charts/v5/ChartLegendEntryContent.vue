<template>
  <SeriesSwatch
    :symbol="item.symbol"
    :class="{ 'tw:invisible': item.hidden }"
  />
  <!-- The name is cut off before the value gets less room. Its end, which
       tells a forecast from a hindcast, stays the longest; when that does not
       fit either, the name is cut off at its end, so that its start stays. -->
  <span
    class="tw:flex tw:min-w-0 tw:whitespace-pre"
    :class="{ 'tw:line-through': item.hidden }"
  >
    <span
      v-if="isCutAtEnd"
      class="tw:truncate tw:leading-normal"
      data-legend-name
      >{{ name.end ? `${name.start} ${name.end}` : name.start }}</span
    >
    <template v-else>
      <span
        class="tw:truncate tw:leading-normal"
        :class="{ shortened }"
        data-legend-name
        >{{ shortened ?? name.start }}</span
      ><span
        v-if="name.end"
        class="tw:max-w-full tw:shrink-0 tw:overflow-hidden tw:text-ellipsis tw:leading-normal"
        >{{ ` ${name.end}` }}</span
      >
    </template>
  </span>
  {{ ' ' }}
  <!-- As wide as the widest value it can have, whatever it has now -->
  <span
    v-if="room"
    class="tw:relative tw:inline-flex tw:shrink-0 tw:whitespace-pre tw:font-bold tw:tabular-nums"
    data-legend-value
  >
    <span
      v-for="(texts, index) in room"
      :key="index"
      class="tw:invisible tw:inline-grid"
      aria-hidden="true"
    >
      <span
        v-for="text in texts"
        :key="text"
        class="tw:col-start-1 tw:row-start-1"
        >{{ text }}</span
      >
    </span>
    <span class="tw:absolute tw:end-0">{{ text }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { splitName, type LegendItem } from '@/lib/charts/v5/legend'
import type { LegendValue, ValueRoom } from '@/lib/charts/v5/legendValues'
import SeriesSwatch from './SeriesSwatch.vue'

const props = defineProps<{
  item: LegendItem
  value?: LegendValue
  /** Instead of the text of the value and its unit */
  valueText?: string
  unit?: string
  room?: ValueRoom
  /** The start of the name when there is no room for all of it */
  shortened?: string
  /** There is no room for the end of the name */
  isCutAtEnd?: boolean
}>()

const name = computed(() => splitName(props.item.shortName))
const text = computed(() => {
  if (!props.value) return ''
  if (props.value.state !== 'value') return '–'
  if (props.valueText !== undefined) return props.valueText
  return props.unit ? `${props.value.text} ${props.unit}` : props.value.text
})
</script>

<style scoped>
/* Not in the text, which is part of the accessible name */
.shortened::after {
  content: '…';
}
</style>
