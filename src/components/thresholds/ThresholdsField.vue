<template>
  <div class="threshold_field tw:px-2 tw:py-1">
    <!-- Two lines of their own: the date does not set the room of the name -->
    <span class="threshold_field__line">
      <span class="threshold_field__level" :title="levelName">
        <ThresholdLevelMark :icon="crossing.icon" :color="crossing.color" />
        <span class="tw:truncate">{{ levelName }}</span>
      </span>
      <span
        class="threshold_field__location tw:flex tw:items-baseline tw:gap-2"
      >
        <span class="tw:truncate" :title="locationName">{{
          locationName
        }}</span>
        <span v-if="offMap" class="tw:shrink-0 tw:text-sm tw:text-muted">
          {{ t('thresholds.notOnMap') }}
        </span>
      </span>
      <span class="threshold_field__end">
        <template v-if="crossing.maxValue !== undefined">
          <span class="tw:text-sm tw:opacity-75">{{
            t('thresholds.max')
          }}</span>
          {{ crossing.maxValue
          }}<template v-if="parameter?.unit"
            >&thinsp;{{ parameter.unit }}</template
          >
        </template>
      </span>
    </span>
    <span class="threshold_field__line tw:text-sm tw:opacity-75">
      <span class="tw:flex-1 tw:min-w-0 tw:truncate" :title="parameterText">
        {{ parameterText }}
      </span>
      <span class="threshold_field__end">{{ peakText }}</span>
    </span>
  </div>
</template>

<script setup lang="ts">
import type { Crossing } from '@/lib/thresholds/model'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import ThresholdLevelMark from './ThresholdLevelMark.vue'
import { toShortHumanReadableDate } from '@/lib/date'
import { peakDistance } from '@/lib/thresholds/overview'
import { useParametersStore } from '@/stores/parameters'
import { useLocationNamesStore } from '@/stores/locationNames'

interface Props {
  crossing: Crossing
  /** The system time, in milliseconds */
  now: number
  /** What the row has more than this crossing, in words */
  extra?: string
  /** The location has no marker on the map */
  offMap?: boolean
}

const props = defineProps<Props>()
const { t } = useI18n()

const parameterStore = useParametersStore()
const locationNamesStore = useLocationNamesStore()

const levelName = computed(
  () =>
    props.crossing.levelName ??
    t('thresholds.severity', { severity: props.crossing.severity }),
)

const parameter = computed(() =>
  parameterStore.byId(props.crossing.parameterId),
)

const parameterText = computed(() => {
  const name =
    parameter.value?.name ??
    parameter.value?.shortName ??
    props.crossing.parameterId
  return props.extra ? `${name} · ${props.extra}` : name
})

const locationName = computed(
  () =>
    locationNamesStore.byId(props.crossing.locationId) ??
    props.crossing.locationId,
)

// Of the peak only: FEWS does not say when the crossing ends
const peakText = computed(() => {
  const time = props.crossing.maxValueTime
  const distance = peakDistance(time, props.now)
  if (!distance) return ''
  const age = t(`thresholds.unit.${distance.unit}`, { value: distance.value })
  const relative = distance.ahead
    ? t('thresholds.ahead', { time: age })
    : t('thresholds.passed', { time: age })
  return `${toShortHumanReadableDate(time)} · ${relative}`
})
</script>

<style scoped>
.threshold_field__line {
  display: flex;
  align-items: baseline;
  column-gap: 8px;
}

/* The name of the level gives way before that of the location */
.threshold_field__level {
  display: flex;
  flex: 0 1000 auto;
  align-items: center;
  align-self: center;
  gap: 4px;
  min-width: 2rem;
  max-width: 7rem;
  overflow: hidden;
  /* The edge of the icon is not cut off */
  padding: 1px;
}

.threshold_field__location {
  flex: 1 1 auto;
  min-width: 0;
}

.threshold_field__end {
  flex: none;
  text-align: end;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
</style>
