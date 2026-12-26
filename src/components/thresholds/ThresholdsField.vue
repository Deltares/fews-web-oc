<template>
  <div class="threshold_field tw:px-2 tw:py-1">
    <span class="threshold_field__level" :title="levelName">
      <ThresholdLevelMark :icon="crossing.icon" :color="crossing.color" />
      <span class="tw:truncate">{{ levelName }}</span>
    </span>
    <span class="tw:truncate" :title="locationName">{{ locationName }}</span>
    <span class="tw:text-end tw:whitespace-nowrap tw:tabular-nums">
      <template v-if="crossing.maxValue !== undefined">
        <span class="tw:text-sm tw:opacity-75">{{ t('thresholds.max') }}</span>
        {{ crossing.maxValue
        }}<template v-if="parameter?.unit"
          >&thinsp;{{ parameter.unit }}</template
        >
      </template>
    </span>
    <span
      class="threshold_field__parameter tw:truncate tw:text-sm tw:opacity-75"
      :title="parameterText"
    >
      {{ parameterText }}
    </span>
    <span
      class="tw:text-end tw:text-sm tw:opacity-75 tw:whitespace-nowrap tw:tabular-nums"
    >
      {{ peakText }}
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
.threshold_field {
  display: grid;
  grid-template-columns: fit-content(7rem) minmax(0, 1fr) auto;
  column-gap: 8px;
  align-items: baseline;
}

.threshold_field__level {
  display: flex;
  align-items: center;
  align-self: center;
  gap: 4px;
  min-width: 2rem;
  overflow: hidden;
  /* The edge of the icon is not cut off */
  padding: 1px;
}

/* Under the location, past the level */
.threshold_field__parameter {
  grid-column: 1 / span 2;
}
</style>
