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
/**
 * A count or a dot on (or with `inline`, after) its content, the
 * replacement of v-badge. The badge itself is hidden from assistive
 * technology: give it a `label` (e.g. "3 unread messages") to tell what it
 * means. Above `max` it shows `max+`.
 */
import { computed } from 'vue'
import { chipColorStyle, type UiTokenColor } from '../chip/chip'

const props = withDefaults(
  defineProps<{
    content?: string | number
    /** A dot instead of the content */
    dot?: boolean
    color?: UiTokenColor | (string & {})
    /** Numbers above it show as `max+` */
    max?: number
    /** After the content instead of on its corner */
    inline?: boolean
    /** What the badge means, for screen readers */
    label?: string
    /** Hides the badge, not the content */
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
