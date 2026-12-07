<template>
  <MenuSubTrigger :class="menuItemClasses">
    <span class="tw:flex-1"><slot /></span>
    <svg
      aria-hidden="true"
      data-mirror
      viewBox="0 0 24 24"
      class="tw:size-4 tw:text-(--ui-muted)"
    >
      <path fill="currentColor" d="M8.6 16.6 13.2 12 8.6 7.4 10 6l6 6-6 6z" />
    </svg>
  </MenuSubTrigger>
</template>

<script setup lang="ts">
import { MenuSubTrigger } from '@ui-sdk/vue/menu'
import { menuItemClasses } from './classes'
</script>
