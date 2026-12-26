<template>
  <MenuCheckboxItem
    v-model:checked="checked"
    :value="value"
    :label="label"
    :disabled="disabled"
    :class="menuItemClasses"
  >
    <MenuItemIndicator keep-mounted class="tw:text-(--ui-brand)">
      <UiIcon
        name="mdi-check"
        size="sm"
        :class="checked ? undefined : 'tw:invisible'"
      />
    </MenuItemIndicator>
    <slot />
  </MenuCheckboxItem>
</template>

<script setup lang="ts">
/**
 * A choice in a menu that is on or off by itself; the menu stays open, to
 * change several. One that is on has a check mark before it.
 */
import { MenuCheckboxItem, MenuItemIndicator } from '@ui-sdk/vue/menu'
import UiIcon from '../icon/UiIcon.vue'
import { menuItemClasses } from './classes'

defineProps<{
  value: string
  /** What typing in the menu matches, when the content is not plain text */
  label?: string
  disabled?: boolean
}>()

const checked = defineModel<boolean>('checked', { default: false })
</script>
