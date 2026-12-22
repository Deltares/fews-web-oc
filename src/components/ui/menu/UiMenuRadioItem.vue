<template>
  <MenuRadioItem
    :value="value"
    :label="label"
    close-on-select
    :class="menuItemClasses"
  >
    <slot />
    <MenuItemIndicator class="tw:ms-auto tw:text-(--ui-brand)">
      <UiIcon name="mdi-check" size="sm" />
    </MenuItemIndicator>
  </MenuRadioItem>
</template>

<script setup lang="ts">
/** One choice in a `UiMenuRadioGroup`; the chosen one has a check mark */
import { MenuItemIndicator, MenuRadioItem } from '@ui-sdk/vue/menu'
import UiIcon from '../icon/UiIcon.vue'
import { menuItemClasses } from './classes'

defineProps<{
  value: string
  /** What typing in the menu matches, when the content is not plain text */
  label?: string
}>()
</script>
