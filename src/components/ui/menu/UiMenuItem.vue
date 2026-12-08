<template>
  <MenuItem :class="menuItemClasses">
    <slot />
  </MenuItem>
</template>

<script setup lang="ts">
import { MenuItem } from '@ui-sdk/vue/menu'
import { menuItemClasses } from './classes'
</script>
