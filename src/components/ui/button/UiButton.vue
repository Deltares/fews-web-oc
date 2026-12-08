<template>
  <Button :class="buttonClasses(variant)" data-name="ui-button">
    <slot />
  </Button>
</template>

<script setup lang="ts">
/**
 * Button on top of the ui-sdk.dev Button behavior. Native attributes and
 * listeners pass through: return a Promise from @click to make it pending.
 */
import { Button } from '@ui-sdk/vue/button'
import { buttonClasses, type UiButtonVariant } from './variants'

withDefaults(defineProps<{ variant?: UiButtonVariant }>(), {
  variant: 'text',
})
</script>
