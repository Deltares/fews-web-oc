<template>
  <div
    :class="
      show && [
        'tw:flex tw:flex-none tw:flex-wrap tw:items-center tw:gap-x-2 tw:px-2 tw:py-1',
        'tw:text-(length:--ui-font-size) tw:text-(--ui-on-surface)',
        'tw:bg-[color-mix(in_srgb,var(--ui-warning)_15%,var(--ui-surface))]',
        'tw:[--ui-button-outlined-text:var(--ui-on-surface)] tw:[--ui-button-outlined-border:currentColor]',
        'tw:border-0 tw:border-b-(length:--ui-border-width) tw:border-solid tw:border-(--ui-warning)',
      ]
    "
  >
    <UiIcon v-if="show" :name="icon" />
    <!-- Always there, so screen readers announce the text when it appears -->
    <output class="tw:min-w-0 tw:flex-1 tw:basis-48">{{
      show ? text : ''
    }}</output>
    <div v-if="show && $slots.actions" class="tw:flex tw:flex-wrap tw:gap-1">
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
/** A line above the report about its state. It does not take the focus. */
import UiIcon from '@/components/ui/icon/UiIcon.vue'

defineProps<{
  show: boolean
  text: string
  icon: string
}>()

defineSlots<{ actions?(): unknown }>()
</script>
