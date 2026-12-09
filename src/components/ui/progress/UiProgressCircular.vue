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
/**
 * A circular progress indicator, the replacement of v-progress-circular.
 * Without a `value` (or with null) it spins. With a `label` it is a
 * progressbar (ui-sdk.dev Progress); without one it is decorative, e.g. in a
 * button that is busy, which already tells assistive technology.
 *
 * The size follows the icon sizes (`sm`, `md`, `lg` per density, or a fixed
 * size), the colour is currentColor unless `color` picks a token.
 */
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
    /** 0–100; null or undefined while it is not known how far it is */
    value?: number | null
    /** As UiIcon: `sm`, `md` or `lg` follow the density; a number is px */
    size?: UiIconSize
    /** Stroke width, in 1/24 of the size */
    width?: number
    color?: UiProgressColor
    /** Accessible name; without it the indicator is decorative */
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
