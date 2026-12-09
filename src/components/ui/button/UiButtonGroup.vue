<template>
  <div
    role="group"
    data-name="ui-button-group"
    class="tw:inline-flex tw:items-stretch tw:isolate"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
/**
 * Buttons that belong together, the replacement of v-btn-group. The group
 * owns the outer corners and the buttons share their borders; it sets the
 * variant and size of buttons that do not set their own. Name the group
 * with `aria-label`.
 */
import { provideButtonGroup } from './group'
import type { UiButtonSize, UiButtonVariant } from './variants'

const props = withDefaults(
  defineProps<{ variant?: UiButtonVariant; size?: UiButtonSize }>(),
  { variant: 'outlined', size: undefined },
)

provideButtonGroup({
  variant: () => props.variant,
  size: () => props.size,
})
</script>
