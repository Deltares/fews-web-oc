<template>
  <MenuSubContent :class="menuContentClasses">
    <slot />
  </MenuSubContent>
</template>

<script setup lang="ts">
import { MenuSubContent } from '@ui-sdk/vue/menu'
import { menuContentClasses } from './classes'
</script>
