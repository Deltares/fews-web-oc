<template>
  <MenuSubTrigger :class="menuItemClasses">
    <span class="tw:flex-1"><slot /></span>
    <i
      aria-hidden="true"
      data-mirror
      class="mdi mdi-chevron-right tw:text-base tw:leading-none tw:text-(--ui-muted)"
    />
  </MenuSubTrigger>
</template>

<script setup lang="ts">
import { MenuSubTrigger } from '@ui-sdk/vue/menu'
import { menuItemClasses } from './classes'
</script>
