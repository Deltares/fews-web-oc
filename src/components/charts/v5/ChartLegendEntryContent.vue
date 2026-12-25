<template>
  <SeriesSwatch
    :symbol="item.symbol"
    :class="{ 'tw:invisible': item.hidden }"
  />
  <span
    class="tw:flex tw:min-w-0 tw:whitespace-pre"
    :class="{ 'tw:line-through': item.hidden }"
    ><span class="tw:truncate tw:leading-normal">{{ name.start }}</span
    ><span v-if="name.end" class="tw:shrink-0 tw:leading-normal">{{
      ` ${name.end}`
    }}</span></span
  >
  <span
    v-if="valueLength"
    class="tw:shrink-0 tw:text-end tw:font-bold tw:tabular-nums"
    :style="{ minWidth: `${valueLength}ch` }"
    data-legend-value
    ><LegendValueText :value="value" :unit="unit" short
  /></span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { splitName, type LegendItem } from '@/lib/charts/v5/legend'
import type { LegendValue } from '@/lib/charts/v5/legendValues'
import LegendValueText from './LegendValueText.vue'
import SeriesSwatch from './SeriesSwatch.vue'

const props = defineProps<{
  item: LegendItem
  value?: LegendValue
  unit?: string
  valueLength?: number
}>()

const name = computed(() => splitName(props.item.shortName))
</script>
