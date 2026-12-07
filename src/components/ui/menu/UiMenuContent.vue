<template>
  <MenuContent :class="menuContentClasses" :side-offset="4" align="start">
    <slot />
  </MenuContent>
</template>

<script setup lang="ts">
import { MenuContent } from '@ui-sdk/vue/menu'
import { menuContentClasses } from './classes'
</script>
