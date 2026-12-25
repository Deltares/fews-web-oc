<template>
  <template v-if="value?.state === 'value'">{{
    unit ? `${value.text} ${unit}` : value.text
  }}</template>
  <template v-else-if="value && short">
    <span class="tw:text-muted" aria-hidden="true">–</span>
    <span class="tw:sr-only">{{ text }}</span>
  </template>
  <span v-else-if="value" class="tw:font-normal tw:text-muted">{{ text }}</span>
</template>

<script setup lang="ts">
/** The value of a series at the selected time, or why there is none */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import type { LegendValue } from '@/lib/charts/v5/legendValues'

const props = defineProps<{
  value?: LegendValue
  unit?: string
  /** A dash instead of words, which are then only for a screen reader */
  short?: boolean
}>()

const { t } = useI18n()
const { d } = useDisplayDateFormat()

const text = computed(() => {
  const { value } = props
  if (value?.state === 'ended') {
    return t('charts.endedAt', { time: d(value.time, 'shortDateTime') })
  }
  if (value?.state === 'notStarted') {
    return t('charts.startsAt', { time: d(value.time, 'shortDateTime') })
  }
  return t('charts.noValue')
})
</script>
