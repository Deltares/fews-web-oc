<template>
  <Label
    data-name="ui-label"
    class="tw:inline-block tw:text-(length:--ui-font-size) tw:font-medium tw:text-(--ui-muted)"
  >
    <slot />
  </Label>
</template>

<script setup lang="ts">
import { Label } from '@ui-sdk/vue/label'
</script>
