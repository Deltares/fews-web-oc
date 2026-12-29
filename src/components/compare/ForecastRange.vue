<template>
  <!-- The dates of the bar for who can't see it, and on hover -->
  <div class="forecast-range" :title="dates">
    <span class="tw:sr-only">{{ dates }}</span>
    <div class="forecast-range__track tw:bg-(--ui-border)"></div>
    <div
      v-if="startForecastTime"
      class="forecast-range__indicator tw:bg-secondary"
      :style="hindcastStyle"
    ></div>
    <div
      v-if="endForecastTime"
      class="forecast-range__indicator tw:bg-primary"
      :style="forecastStyle"
    ></div>
    <div class="forecast-range__now" :style="nowStyle"></div>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { toShortHumanReadableDate } from '@/lib/date'
import { systemTimeAuthority } from '@/services/system-time'

interface Props {
  startTime: Date
  endTime: Date
  timeZero: Date
  /** Undefined when the run does not say */
  startForecastTime?: Date
  endForecastTime?: Date
  details?: string
}

const { startTime, endTime, startForecastTime, endForecastTime, timeZero } =
  defineProps<Props>()

const { t } = useI18n()

const dates = computed(() =>
  [
    startForecastTime &&
      t('workflow.outputStart', {
        time: toShortHumanReadableDate(startForecastTime),
      }),
    `T0 ${toShortHumanReadableDate(timeZero)}`,
    endForecastTime &&
      t('workflow.outputEnd', {
        time: toShortHumanReadableDate(endForecastTime),
      }),
  ]
    .filter(Boolean)
    .join(', '),
)

const forecastStyle = computed(() => ({
  color: 'white',
  left: `${(((timeZero?.getTime() ?? endTime.getTime()) - startTime.getTime()) / (endTime.getTime() - startTime.getTime())) * 100}%`,
  width: `${(((endForecastTime?.getTime() ?? endTime.getTime()) - (timeZero?.getTime() ?? endTime.getTime())) / (endTime.getTime() - startTime.getTime())) * 100}%`,
}))

const hindcastStyle = computed(() => ({
  color: 'white',
  left: `${(((startForecastTime?.getTime() ?? endTime.getTime()) - startTime.getTime()) / (endTime.getTime() - startTime.getTime())) * 100}%`,
  width: `${(((timeZero?.getTime() ?? endTime.getTime()) - (startForecastTime?.getTime() ?? endTime.getTime())) / (endTime.getTime() - startTime.getTime())) * 100}%`,
}))

const nowStyle = computed(() => ({
  backgroundColor: 'currentColor',
  left: `${((systemTimeAuthority.now().getTime() - startTime.getTime()) / (endTime.getTime() - startTime.getTime())) * 100}%`,
  width: '2px',
}))
</script>

<style scoped>
.forecast-range {
  position: relative;
  width: 100%;
  height: 6px;
}

.forecast-range__track {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
}

.forecast-range__indicator {
  position: absolute;
  top: 0;
  height: 100%;
  display: inline-block;
}

.forecast-range__now {
  position: absolute;
  top: -2px;
  height: calc(100% + 2px);
  display: inline-block;
}
</style>
