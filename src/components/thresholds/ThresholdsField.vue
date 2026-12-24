<template>
  <div class="tw:flex">
    <div class="threshold_field__border tw:flex-none" />
    <div class="threshold_field__container tw:flex tw:flex-row tw:mt-1 tw:mb-2">
      <div
        class="threshold_field__location_parameter tw:ms-2 tw:flex tw:flex-col"
      >
        <span class="tw:truncate" :title="maxLocationName">
          {{ maxLocationName }}
        </span>
        <span
          class="tw:text-sm tw:opacity-75 tw:truncate"
          :title="parameterName"
        >
          {{ parameterName }}
        </span>
      </div>
      <div class="tw:flex-col tw:ms-2">
        <span class="tw:inline"> <slot name="append"></slot> </span>
      </div>
      <div
        class="threshold_field__value_date tw:ms-2 tw:me-2 tw:flex tw:flex-col tw:items-end"
      >
        <span> {{ crossing.maxValue }}&thinsp;{{ parameterUnit }} </span>
        <span class="tw:text-sm tw:opacity-75 tw:truncate">
          {{ timeToMaxString }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { toDateAbsDifferenceString, toShortHumanReadableDate } from '@/lib/date'
import type { LevelThresholdCrossings } from '@deltares/fews-pi-requests'
import { useIntervalFn, useNow } from '@vueuse/core'
import { computed } from 'vue'
import { useParametersStore } from '@/stores/parameters'
import { useLocationNamesStore } from '@/stores/locationNames'

interface Props {
  crossing: LevelThresholdCrossings
  timeIsRelative?: boolean
}

const props = defineProps<Props>()

const parameterStore = useParametersStore()
const locationNamesStore = useLocationNamesStore()

const NOW_REFRESH_INTERVAL = 1000
const now = useNow({
  scheduler: (cb) => useIntervalFn(cb, NOW_REFRESH_INTERVAL),
})

const maxColor = computed(() => props.crossing.color)

const timeToMaxString = computed(() => {
  if (props.timeIsRelative) {
    return toDateAbsDifferenceString(now.value, props.crossing.maxValueTime, {
      excludeSeconds: true,
      relativeFormat: true,
    })
  }
  return toShortHumanReadableDate(props.crossing.maxValueTime)
})

const parameter = computed(() => {
  return parameterStore.byId(props.crossing.parameterId)
})

const parameterName = computed(
  () =>
    parameter.value?.name ??
    parameter.value?.shortName ??
    props.crossing.parameterId,
)

const maxLocationName = computed(
  () =>
    locationNamesStore.byId(props.crossing.locationId) ??
    props.crossing.locationId,
)

const parameterUnit = computed(() => {
  return parameter.value?.unit
})
</script>

<style scoped>
.threshold_field__border {
  background-color: v-bind(maxColor);
  width: 7px;
}

.threshold_field__container {
  width: calc(100% - 7px);
}

.threshold_field__location_parameter {
  flex: 10;
  min-width: 0;
}

.threshold_field__value_date {
  flex: 1 0 90px;
}

.threshold_field {
  font-size: 0.875rem;
}
</style>
