<template>
  <Progress
    :value="percent"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
    data-name="ui-progress-linear"
    class="tw:block tw:w-full"
    :style="progressColorStyle(color)"
  >
    <ProgressTrack
      class="tw:relative tw:block tw:w-full tw:overflow-hidden tw:bg-[color-mix(in_srgb,var(--ui-progress-color)_24%,transparent)]"
      :style="{ height: typeof height === 'number' ? `${height}px` : height }"
    >
      <ProgressIndicator
        data-name="ui-progress-indicator"
        class="tw:block tw:h-full tw:bg-(--ui-progress-color) tw:transition-[width] tw:data-indeterminate:w-2/5 tw:data-indeterminate:animate-[ui-progress-linear_1.5s_ease-in-out_infinite] tw:motion-reduce:data-indeterminate:w-full tw:motion-reduce:data-indeterminate:animate-none tw:motion-reduce:data-indeterminate:opacity-50"
      />
    </ProgressTrack>
  </Progress>
</template>

<script setup lang="ts">
/**
 * A progress bar, the replacement of v-progress-linear, on top of the
 * ui-sdk.dev Progress behavior (progressbar role and value). Without a
 * `value` (or with null) a bar sweeps across the track. Name it with
 * `label`; without one it is hidden from assistive technology.
 */
import { computed } from 'vue'
import {
  Progress,
  ProgressIndicator,
  ProgressTrack,
} from '@ui-sdk/vue/progress'
import {
  progressColorStyle,
  progressPercent,
  type UiProgressColor,
} from './progress'

const props = withDefaults(
  defineProps<{
    /** 0–100; null or undefined while it is not known how far it is */
    value?: number | null
    /** Height of the bar: a number is px, a string a CSS length */
    height?: number | string
    color?: UiProgressColor
    /** Accessible name; without it the bar is decorative */
    label?: string
  }>(),
  { value: null, height: 4, color: 'primary', label: undefined },
)

const percent = computed(() => progressPercent(props.value))
</script>
