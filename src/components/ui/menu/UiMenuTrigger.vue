<template>
  <MenuTrigger :class="buttonClasses(variant, { icon })">
    <slot />
  </MenuTrigger>
</template>

<script setup lang="ts">
import { MenuTrigger } from '@ui-sdk/vue/menu'
import { buttonClasses, type UiButtonVariant } from '../button/variants'

withDefaults(
  defineProps<{
    variant?: UiButtonVariant
    /** Square, for only an icon; give it an aria-label */
    icon?: boolean
  }>(),
  {
    variant: 'text',
    icon: false,
  },
)
</script>
