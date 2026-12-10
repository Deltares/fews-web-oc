<template>
  <component
    :is="label ? Progress : 'span'"
    v-bind="rootProps"
    data-name="ui-progress-circular"
    :data-indeterminate="percent === null ? '' : undefined"
    :class="[iconBaseClasses, sizing.class]"
    :style="[sizing.style, progressColorStyle(color)]"
  >
    <svg
      viewBox="0 0 24 24"
      fill="none"
      class="tw:size-full tw:-rotate-90"
      :class="
        percent === null &&
        'tw:animate-spin tw:[animation-duration:1.4s] tw:motion-reduce:animate-none'
      "
      aria-hidden="true"
    >
      <circle
        v-if="percent !== null"
        cx="12"
        cy="12"
        r="10"
        class="tw:stroke-(--ui-progress-color)"
        :stroke-width="width"
        stroke-opacity="0.24"
      />
      <circle
        cx="12"
        cy="12"
        r="10"
        class="tw:stroke-(--ui-progress-color)"
        :stroke-width="width"
        stroke-linecap="round"
        pathLength="100"
        :stroke-dasharray="percent === null ? '25 100' : `${percent} 100`"
        :class="
          percent === null
            ? 'tw:animate-[ui-progress-circular_1.4s_ease-in-out_infinite] tw:motion-reduce:animate-none'
            : 'tw:transition-[stroke-dasharray]'
        "
      />
    </svg>
  </component>
</template>

<script setup lang="ts">
// Without a label it is decorative: a busy button already tells assistive
// technology.
import { computed } from 'vue'
import { Progress } from '@ui-sdk/vue/progress'
import { iconBaseClasses, iconSize, type UiIconSize } from '../icon/icon'
import {
  progressColorStyle,
  progressPercent,
  type UiProgressColor,
} from './progress'

const props = withDefaults(
  defineProps<{
    value?: number | null
    size?: UiIconSize
    // In 1/24 of the size
    width?: number
    color?: UiProgressColor
    label?: string
  }>(),
  {
    value: null,
    size: 'md',
    width: 2.5,
    color: undefined,
    label: undefined,
  },
)

const percent = computed(() => progressPercent(props.value))
const sizing = computed(() => iconSize(props.size))
const rootProps = computed(() =>
  props.label
    ? { value: percent.value, 'aria-label': props.label }
    : { 'aria-hidden': 'true' },
)
</script>
