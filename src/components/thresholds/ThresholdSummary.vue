<template>
  <component
    :is="selectable ? 'button' : 'div'"
    :type="selectable ? 'button' : undefined"
    :aria-pressed="selectable ? isSelected : undefined"
    v-bind="selectable ? { onClick: onPanelClick } : {}"
    class="tw:w-full tw:p-0 tw:text-start tw:font-[inherit] tw:aria-pressed:bg-active"
    :class="[cardClasses('outlined'), { 'tw:cursor-pointer': selectable }]"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <template v-for="(crossing, index) in crossings">
      <ThresholdsParameter
        v-if="index === 0 || isSelected"
        :key="crossing.parameterId"
        :crossing="crossing"
        :time-is-relative="relativeFormat"
      >
        <template #append v-if="crossings.length > 1 && !isSelected">
          <UiChip variant="filled" color="primary">{{
            crossings.length
          }}</UiChip>
        </template>
      </ThresholdsParameter>
    </template>
  </component>
</template>
<script setup lang="ts">
import { cardClasses } from '@/components/ui/card/classes'
import UiChip from '@/components/ui/chip/UiChip.vue'
import ThresholdsParameter from '@/components/thresholds/ThresholdsField.vue'
import { NavigateRoute } from '@/lib/router/types'
import { LevelThresholdCrossings } from '@deltares/fews-pi-requests'
import { ref } from 'vue'

interface Props {
  crossings: LevelThresholdCrossings[]
  isSelected?: boolean
  selectable?: boolean
}

const {
  crossings,
  isSelected = false,
  selectable = false,
} = defineProps<Props>()
const relativeFormat = ref(false)

interface Emits {
  navigate: [to: NavigateRoute]
}
const emit = defineEmits<Emits>()

function onMouseEnter() {
  relativeFormat.value = true
}

function onMouseLeave() {
  relativeFormat.value = false
}

function onPanelClick() {
  if (isSelected) {
    closeTimeSeriesDisplay()
  } else {
    // Route to open the crossing in the map
    navigateToLocation(crossings[0].locationId)
  }
}

function closeTimeSeriesDisplay() {
  emit('navigate', { name: 'SpatialDisplay' })
}

function navigateToLocation(locationIds: string) {
  const to = {
    name: 'SpatialDisplayWithLocation',
    params: { locationIds },
  }
  emit('navigate', to)
}
</script>
