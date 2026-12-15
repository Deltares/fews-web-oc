<template>
  <div data-name="ui-card-text" :class="cardTextClasses">
    <slot />
  </div>
</template>

<script setup lang="ts">
/** The padded content of a `UiCard` */
import { cardTextClasses } from './classes'
</script>
