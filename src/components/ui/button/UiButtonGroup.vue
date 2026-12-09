<template>
  <fieldset
    data-name="ui-button-group"
    class="tw:m-0 tw:inline-flex tw:min-w-0 tw:items-stretch tw:border-0 tw:p-0 tw:isolate"
  >
    <slot />
  </fieldset>
</template>

<script setup lang="ts">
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
