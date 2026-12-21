<template>
  <div data-name="ui-card-actions" :class="cardActionsClasses">
    <slot />
  </div>
</template>

<script setup lang="ts">
/**
 * The buttons at the bottom of a `UiCard`, at the start; put a `UiSpacer`
 * before them to move them to the end.
 */
import { cardActionsClasses } from './classes'
</script>
