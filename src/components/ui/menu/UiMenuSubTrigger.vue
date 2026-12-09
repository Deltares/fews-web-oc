<template>
  <MenuSubTrigger :class="menuItemClasses">
    <span class="tw:flex-1"><slot /></span>
    <UiIcon name="mdi-chevron-right" size="sm" color="muted" data-mirror />
  </MenuSubTrigger>
</template>

<script setup lang="ts">
import { MenuSubTrigger } from '@ui-sdk/vue/menu'
import { menuItemClasses } from './classes'
import UiIcon from '../icon/UiIcon.vue'
</script>
