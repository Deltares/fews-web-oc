<template>
  <div data-name="ui-card-subtitle" :class="cardSubtitleClasses">
    <slot />
  </div>
</template>

<script setup lang="ts">
/** The muted line below the title of a `UiCard` */
import { cardSubtitleClasses } from './classes'
</script>
