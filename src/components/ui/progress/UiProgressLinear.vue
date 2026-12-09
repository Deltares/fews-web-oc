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
    value?: number | null
    height?: number | string
    color?: UiProgressColor
    label?: string
  }>(),
  { value: null, height: 4, color: 'primary', label: undefined },
)

const percent = computed(() => progressPercent(props.value))
</script>
