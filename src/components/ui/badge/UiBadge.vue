<template>
  <span
    data-name="ui-badge"
    class="tw:relative tw:inline-flex tw:items-center tw:align-middle"
  >
    <slot />
    <template v-if="show">
      <span
        aria-hidden="true"
        data-name="ui-badge-mark"
        :data-dot="dot ? '' : undefined"
        :class="[
          'tw:inline-flex tw:items-center tw:justify-center tw:rounded-full tw:font-medium tw:leading-none tw:whitespace-nowrap',
          'tw:bg-(--ui-chip-color) tw:text-(--ui-chip-on-color) tw:pointer-events-none',
          dot
            ? 'tw:size-2'
            : 'tw:h-[1.25rem] tw:min-w-[1.25rem] tw:px-[0.375rem] tw:text-[0.75rem]',
          inline
            ? 'tw:ms-1'
            : 'tw:absolute tw:top-0 tw:end-0 tw:translate-x-1/2 tw:-translate-y-1/2 tw:rtl:-translate-x-1/2',
        ]"
        :style="chipColorStyle(color)"
        >{{ dot ? '' : text }}</span
      >
      <span v-if="label" class="tw:sr-only">{{ label }}</span>
    </template>
  </span>
</template>

<script setup lang="ts">
// The mark is aria-hidden: `label` tells screen readers what it means.
import { computed } from 'vue'
import { chipColorStyle, type UiTokenColor } from '../chip/chip'

const props = withDefaults(
  defineProps<{
    content?: string | number
    dot?: boolean
    color?: UiTokenColor | (string & {})
    max?: number
    inline?: boolean
    label?: string
    show?: boolean
  }>(),
  {
    content: undefined,
    dot: false,
    color: 'primary',
    max: undefined,
    inline: false,
    label: undefined,
    show: true,
  },
)

const text = computed(() => {
  const { content, max } = props
  if (typeof content === 'number' && max !== undefined && content > max) {
    return `${max}+`
  }
  return content === undefined ? '' : String(content)
})
</script>
