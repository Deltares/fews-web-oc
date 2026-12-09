<template>
  <Label
    data-name="ui-label"
    class="tw:inline-block tw:text-(length:--ui-font-size) tw:font-medium tw:text-(--ui-muted)"
  >
    <slot />
  </Label>
</template>

<script setup lang="ts">
/**
 * A native <label>, the replacement of v-label: name a control by `for`
 * (its id) or by wrapping it. Controls a <label> can't reach (a radio group,
 * a slider) take it as their name through ui-sdk.dev Label.
 */
import { Label } from '@ui-sdk/vue/label'
</script>
