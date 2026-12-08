<template>
  <MenuTrigger :class="buttonClasses(variant)">
    <slot />
  </MenuTrigger>
</template>

<script setup lang="ts">
import { MenuTrigger } from '@ui-sdk/vue/menu'
import { buttonClasses, type UiButtonVariant } from '../button/variants'

withDefaults(defineProps<{ variant?: UiButtonVariant }>(), {
  variant: 'text',
})
</script>
