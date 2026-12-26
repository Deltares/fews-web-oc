<template>
  <component
    :is="selectable ? 'button' : 'div'"
    :type="selectable ? 'button' : undefined"
    :aria-pressed="selectable ? isSelected : undefined"
    v-bind="selectable ? { onClick: onPanelClick } : {}"
    class="tw:w-full tw:p-0 tw:text-start tw:font-[inherit] tw:aria-pressed:bg-active"
    :class="[cardClasses('outlined'), { 'tw:cursor-pointer': selectable }]"
  >
    <template
      v-for="(crossing, index) in crossings"
      :key="`${crossing.parameterId}-${index}`"
    >
      <ThresholdsField
        v-if="index === 0 || isSelected"
        :crossing="crossing"
        :now="now"
        :extra="isSelected ? undefined : extra"
        :offMap="offMap && index === 0"
      />
    </template>
  </component>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { cardClasses } from '@/components/ui/card/classes'
import ThresholdsField from '@/components/thresholds/ThresholdsField.vue'
import type { NavigateRoute } from '@/lib/router/types'
import { extraCrossings } from '@/lib/thresholds/overview'
import type { Crossing } from '@/lib/thresholds/model'

interface Props {
  /** Of one location, the one to show first */
  crossings: Crossing[]
  /** The system time, in milliseconds */
  now: number
  isSelected?: boolean
  selectable?: boolean
  /** The location has no marker on the map */
  offMap?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  isSelected: false,
  selectable: false,
  offMap: false,
})
const { t } = useI18n()

interface Emits {
  navigate: [to: NavigateRoute]
}
const emit = defineEmits<Emits>()

const extra = computed(() => {
  const more = extraCrossings(props.crossings)
  if (!more) return undefined
  return more.kind === 'parameter'
    ? t('thresholds.extraParameter', more.count)
    : t('thresholds.extraCrossing', more.count)
})

function onPanelClick() {
  if (props.isSelected) {
    emit('navigate', { name: 'SpatialDisplay' })
  } else {
    // Route to open the crossing in the map
    emit('navigate', {
      name: 'SpatialDisplayWithLocation',
      params: { locationIds: props.crossings[0].locationId },
    })
  }
}
</script>
